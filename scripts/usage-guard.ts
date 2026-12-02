/**
 * Checks this billing period's R2 usage against the free allowance, so the site never runs into paid usage.
 *
 * The period is Cloudflare's billing cycle, NOT the calendar month: the account is billed from the 10th to the 9th.
 * Counting from the 1st would miss the first days of the cycle. Set R2_BILLING_DAY if Cloudflare ever moves the cycle.
 *
 *   npx tsx scripts/usage-guard.ts
 *   npx tsx scripts/usage-guard.ts --budget 12345   can a deploy upload 12,345 more files this billing period? (exit 0 or 5)
 *
 * Needs CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN (the token needs "Account Analytics: Read").
 * Exit code: 0 = fine, 1 = warning (≥ WARN of an allowance used), 2 = stop (≥ STOP of reads or storage used),
 * 3 = could not check, 4 = no uploads (≥ STOP of Class A used, reads and storage fine),
 * 5 = with --budget: this deploy's uploads would take Class A over UPLOAD_BUDGET.
 * The workflow .github/workflows/usage-guard.yml takes the site offline on exit code 2 only: visitors only read, so
 * when just the Class A allowance (uploads, writes) is used up, the site stays online while deploys and the Worker's
 * own writes (reports, notification sign-ups, open counter) stop until the next period starts on the 10th.
 */
import fs from "node:fs";
import { pathToFileURL } from "node:url";

/** Cloudflare's free R2 allowance per billing period (Standard storage class). */
export const FREE = { classA: 1_000_000, classB: 10_000_000, storageBytes: 10 * 1e9 };
export const WARN = 0.8;
export const STOP = 0.95;
/**
 * A deploy may only upload while this period's Class A operations, plus its own uploads, stay under this share.
 * It leaves 20% for the Worker's own writes (counters, sign-ups, reports, word suggestions), for Cloudflare's analytics
 * running behind (the period of 10 Nov 2026 reached 900,000 although every deploy had passed this check), and for a fix
 * later in the period. 80% since 2 Dec 2026 (was 60%), at the owner's request.
 */
export const UPLOAD_BUDGET = 0.86; // one time, for the "Burimet" and menu deploy of 2 Dec 2026 (~130,600 files); back to 0.8 after
/** The most files an unattended (scheduled) deploy may upload: a bigger change waits for a deploy someone approves. */
export const SCHEDULED_MAX = 30_000;
/** A ceiling no deploy may pass, even if UPLOAD_BUDGET is raised by hand for one deploy. */
export const HARD_CAP = 0.9;

/** Whether `planned` more uploads fit in this period's budget, given `used` Class A operations so far. */
export function uploadAllowed(used: number, planned: number, budget = UPLOAD_BUDGET): boolean {
  return used + planned <= FREE.classA * Math.min(budget, HARD_CAP);
}

/** The day of the month the Cloudflare billing cycle starts. */
export const BILLING_DAY = Number(process.env.R2_BILLING_DAY ?? 10);
/** Start of the current billing period (UTC midnight of the last billing day on or before `now`). */
export function periodStart(now: Date, day = BILLING_DAY): Date {
  const y = now.getUTCFullYear(), m = now.getUTCMonth();
  return now.getUTCDate() >= day ? new Date(Date.UTC(y, m, day)) : new Date(Date.UTC(y, m - 1, day));
}

// R2 pricing: which operations are billed as Class A or Class B (the rest, like deletes, are free)
const CLASS_A = new Set([
  "ListBuckets", "PutBucket", "ListObjects", "ListObjectsV2", "PutObject", "CopyObject", "CompleteMultipartUpload",
  "CreateMultipartUpload", "UploadPart", "UploadPartCopy", "ListMultipartUploads", "ListParts", "PutBucketEncryption",
  "PutBucketCors", "PutBucketLifecycleConfiguration", "LifecycleStorageTierTransition",
]);
const CLASS_B = new Set([
  "HeadBucket", "HeadObject", "GetObject", "UsageSummary", "GetBucketEncryption", "GetBucketLocation", "GetBucketCors",
  "GetBucketLifecycleConfiguration",
]);

export interface Usage {
  classA: number;
  classB: number;
  storageBytes: number;
}

export function classify(rows: { action: string; requests: number }[]): Pick<Usage, "classA" | "classB"> {
  let classA = 0;
  let classB = 0;
  for (const r of rows) {
    if (CLASS_A.has(r.action)) classA += r.requests;
    else if (CLASS_B.has(r.action)) classB += r.requests;
  }
  return { classA, classB };
}

export type Status = "OK" | "WARNING" | "NO_UPLOADS" | "STOP";

/** What to do: STOP (offline) only for reads or storage; NO_UPLOADS when only the Class A allowance is used up. */
export function decide(u: Usage): Status {
  if (Math.max(u.classB / FREE.classB, u.storageBytes / FREE.storageBytes) >= STOP) return "STOP";
  if (u.classA / FREE.classA >= STOP) return "NO_UPLOADS";
  return worstShare(u) >= WARN ? "WARNING" : "OK";
}

/** The highest share of any free allowance used so far (0.5 = half). */
export function worstShare(u: Usage): number {
  return Math.max(u.classA / FREE.classA, u.classB / FREE.classB, u.storageBytes / FREE.storageBytes);
}

const QUERY = `query ($account: String!, $start: Time!, $end: Time!) {
  viewer { accounts(filter: { accountTag: $account }) {
    ops: r2OperationsAdaptiveGroups(limit: 1000, filter: { datetime_geq: $start, datetime_leq: $end }) {
      sum { requests } dimensions { actionType }
    }
    storage: r2StorageAdaptiveGroups(limit: 1000, filter: { datetime_geq: $start, datetime_leq: $end }) {
      max { payloadSize metadataSize } dimensions { bucketName }
    }
  } }
}`;

interface GraphqlResult {
  data?: { viewer: { accounts: {
    ops: { sum: { requests: number }; dimensions: { actionType: string } }[];
    storage: { max: { payloadSize: number; metadataSize: number }; dimensions: { bucketName: string } }[];
  }[] } };
  errors?: { message: string }[];
}

export async function fetchUsage(account: string, token: string, now = new Date()): Promise<Usage> {
  const start = periodStart(now).toISOString();
  const res = await fetch("https://api.cloudflare.com/client/v4/graphql", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query: QUERY, variables: { account, start, end: now.toISOString() } }),
  });
  const json = (await res.json()) as GraphqlResult;
  if (!res.ok || json.errors?.length || !json.data) {
    throw new Error(`Cloudflare analytics: ${res.status} ${json.errors?.map((e) => e.message).join("; ") ?? ""}`);
  }
  const acc = json.data.viewer.accounts[0];
  if (!acc) throw new Error("Cloudflare analytics: account not found (check CLOUDFLARE_ACCOUNT_ID)");
  const ops = classify(acc.ops.map((r) => ({ action: r.dimensions.actionType, requests: r.sum.requests })));
  const storageBytes = acc.storage.reduce((s, r) => s + r.max.payloadSize + r.max.metadataSize, 0);
  return { ...ops, storageBytes };
}

function pct(n: number, of: number) {
  return `${((n / of) * 100).toFixed(1)}%`;
}

async function main() {
  const account = process.env.CLOUDFLARE_ACCOUNT_ID;
  const token = process.env.CLOUDFLARE_API_TOKEN;
  if (!account || !token) throw new Error("CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN are needed");
  const u = await fetchUsage(account, token);
  const i = process.argv.indexOf("--budget");
  if (i > 0) {
    const planned = Number(process.argv[i + 1]);
    if (!Number.isFinite(planned) || planned < 0) throw new Error("--budget needs the number of files to upload");
    const ok = uploadAllowed(u.classA, planned);
    const line = `Uploads this billing period (since the ${BILLING_DAY}th): ${u.classA.toLocaleString("en")} used + ${planned.toLocaleString("en")} for this deploy = ${pct(u.classA + planned, FREE.classA)} of the free ${FREE.classA.toLocaleString("en")} (limit for deploys: ${Math.min(UPLOAD_BUDGET, HARD_CAP) * 100}%) → ${ok ? "OK" : "TOO MANY, nothing uploaded"}`;
    console.log(line);
    if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, line + "\n");
    // a note on the run page, readable without signing in, so the real number is never a guess
    if (process.env.GITHUB_ACTIONS) console.log(`::notice title=R2 uploads::${line}`);
    process.exitCode = ok ? 0 : 5;
    return;
  }
  const status = decide(u);
  const report = [
    `## R2 usage this billing period (since the ${BILLING_DAY}th): ${status}`,
    "",
    "| | Used | Free each period | Share |",
    "|---|---|---|---|",
    `| Class A (uploads, lists) | ${u.classA.toLocaleString("en")} | ${FREE.classA.toLocaleString("en")} | ${pct(u.classA, FREE.classA)} |`,
    `| Class B (reads) | ${u.classB.toLocaleString("en")} | ${FREE.classB.toLocaleString("en")} | ${pct(u.classB, FREE.classB)} |`,
    `| Storage | ${(u.storageBytes / 1e9).toFixed(2)} GB | ${FREE.storageBytes / 1e9} GB | ${pct(u.storageBytes, FREE.storageBytes)} |`,
    "",
    `Warning at ${WARN * 100}% of any allowance. At ${STOP * 100}% of Class A, deploys and the Worker's writes stop (the site stays online); at ${STOP * 100}% of reads or storage the site goes offline.`,
  ].join("\n");
  console.log(report);
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, report + "\n");
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `status=${status}\n`);
  process.exitCode = { OK: 0, WARNING: 1, STOP: 2, NO_UPLOADS: 4 }[status];
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 3;
  });
}
