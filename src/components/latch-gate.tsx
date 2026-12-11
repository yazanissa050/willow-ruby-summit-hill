import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Copy, Download, KeyRound, ShieldCheck } from "lucide-react";
import { createBrowserHwid, rememberBrowserHwid, storedBrowserHwid } from "@/lib/browser-hwid";
import { testConnection, unlockLicense, type GateResult, type GateSubscription } from "@/lib/keyauth";
import {
  DEFAULT_PROGRAM_PATH,
  LOADER_RUN_COMMAND,
  downloadLoader,
  isWindowsExePath,
  type LoaderConfig,
} from "@/lib/loader-script";

const STORAGE_KEY = "latch-config";

const EMPTY: LoaderConfig = {
  name: "",
  ownerId: "",
  version: "1.0",
  hash: "",
  path: DEFAULT_PROGRAM_PATH,
};

type Phase = "setup" | "gate";

type Notice = {
  tone: "good" | "bad";
  text: string;
};

function readConfig(): LoaderConfig | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const record = parsed as Record<string, unknown>;
    return {
      name: typeof record.name === "string" ? record.name : "",
      ownerId: typeof record.ownerId === "string" ? record.ownerId : "",
      version: typeof record.version === "string" && record.version ? record.version : "1.0",
      hash: typeof record.hash === "string" ? record.hash : "",
      path: typeof record.path === "string" && record.path ? record.path : DEFAULT_PROGRAM_PATH,
    };
  } catch {
    return null;
  }
}

function saveConfig(config: LoaderConfig) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
}

function programName(path: string): string {
  const parts = path.split("\\");
  return parts[parts.length - 1] || "the program";
}

function formatExpiry(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) return undefined;
  const ms = value > 10_000_000_000 ? value : value * 1000;
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(ms));
}

function subscriptionLine(subscriptions: GateSubscription[] | undefined): string | undefined {
  if (!subscriptions || subscriptions.length === 0) return undefined;
  return subscriptions
    .map((entry) => {
      const expiry = formatExpiry(entry.expiry);
      return expiry ? `${entry.name} until ${expiry}` : entry.name;
    })
    .join(", ");
}

function Field({
  id,
  label,
  hint,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label htmlFor={id} className="block">
      <span className="mb-2 block text-sm text-muted">{label}</span>
      {children}
      {hint ? <span className="mt-2 block text-sm text-muted">{hint}</span> : null}
    </label>
  );
}

function Notice({ notice }: { notice: Notice | null }) {
  if (!notice) return null;
  return (
    <p className="mt-4 text-sm leading-relaxed" role="status">
      <span className="text-primary">{notice.tone === "good" ? "Accepted. " : "Not yet. "}</span>
      {notice.text}
    </p>
  );
}

const inputClass =
  "h-12 w-full rounded-xl border border-border bg-raised px-4 text-fg outline-none placeholder:text-muted";

export function LatchGate() {
  const testConnectionFn = useServerFn(testConnection);
  const unlockFn = useServerFn(unlockLicense);
  const [phase, setPhase] = useState<Phase>("setup");
  const [config, setConfig] = useState<LoaderConfig>(EMPTY);
  const [hwid, setHwid] = useState("");
  const [licenseKey, setLicenseKey] = useState("");
  const [code, setCode] = useState("");
  const [needCode, setNeedCode] = useState(false);
  const [busy, setBusy] = useState<"test" | "check" | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [accepted, setAccepted] = useState<GateResult | null>(null);
  const [panel, setPanel] = useState<string | undefined>();
  const [copied, setCopied] = useState<"hwid" | "command" | null>(null);

  useEffect(() => {
    const stored = readConfig();
    if (stored) {
      setConfig(stored);
      if (stored.name && stored.ownerId) setPhase("gate");
    }
    const existing = storedBrowserHwid();
    if (existing) {
      setHwid(existing);
      return;
    }
    void createBrowserHwid().then((id) => {
      rememberBrowserHwid(id);
      setHwid(id);
    });
  }, []);

  function update(partial: Partial<LoaderConfig>) {
    setConfig((current) => ({ ...current, ...partial }));
  }

  function persist(next: LoaderConfig) {
    saveConfig(next);
    setConfig(next);
  }

  async function copyText(value: string, which: "hwid" | "command") {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(which);
      window.setTimeout(() => setCopied((current) => (current === which ? null : current)), 1500);
    } catch {
      setNotice({ tone: "bad", text: "Could not copy. Select the text and copy it manually." });
    }
  }

  async function onTest() {
    const next = {
      ...config,
      name: config.name.trim(),
      ownerId: config.ownerId.trim(),
      version: config.version.trim() || "1.0",
      hash: config.hash.trim(),
      path: config.path.trim() || DEFAULT_PROGRAM_PATH,
    };
    if (!next.name || !next.ownerId) {
      setNotice({ tone: "bad", text: "Enter the application name and owner ID from KeyAuth." });
      return;
    }
    persist(next);
    setBusy("test");
    setNotice(null);
    setAccepted(null);
    try {
      const result = await testConnectionFn({
        data: {
          name: next.name,
          ownerId: next.ownerId,
          version: next.version,
          hash: next.hash || undefined,
        },
      });
      if (result.ok) {
        setPanel(result.panel);
        const counts = [result.users && `${result.users} users`, result.keys && `${result.keys} keys`]
          .filter(Boolean)
          .join(", ");
        setNotice({
          tone: "good",
          text: counts ? `Connected. ${counts}.` : "Connected to KeyAuth.",
        });
        setPhase("gate");
      } else {
        setNotice({ tone: "bad", text: result.message });
      }
    } catch {
      setNotice({ tone: "bad", text: "Could not check the application. Try again." });
    } finally {
      setBusy(null);
    }
  }

  function onSave(event: FormEvent) {
    event.preventDefault();
    const next = {
      ...config,
      name: config.name.trim(),
      ownerId: config.ownerId.trim(),
      version: config.version.trim() || "1.0",
      hash: config.hash.trim(),
      path: config.path.trim() || DEFAULT_PROGRAM_PATH,
    };
    if (!next.name || !next.ownerId) {
      setNotice({ tone: "bad", text: "Enter the application name and owner ID from KeyAuth." });
      return;
    }
    persist(next);
    setNotice(null);
    setPhase("gate");
  }

  async function onUnlock(event: React.FormEvent) {
    event.preventDefault();
    const key = licenseKey.trim();
    const hardware = hwid.trim();
    if (!key) {
      setNotice({ tone: "bad", text: "Enter a license key." });
      return;
    }
    if (hardware.length < 8) {
      setNotice({ tone: "bad", text: "Hardware id must be at least 8 characters." });
      return;
    }
    rememberBrowserHwid(hardware);
    setBusy("check");
    setNotice(null);
    try {
      const result = await unlockFn({
        data: {
          name: config.name.trim(),
          ownerId: config.ownerId.trim(),
          version: config.version.trim() || "1.0",
          hash: config.hash.trim() || undefined,
          key,
          hwid: hardware,
          code: code.trim() || undefined,
        },
      });
      if (result.ok) {
        setAccepted(result);
        setPanel(result.panel ?? panel);
        setNotice(null);
        setNeedCode(false);
      } else {
        setAccepted(null);
        setNeedCode(/2fa/i.test(result.message));
        setNotice({ tone: "bad", text: result.message });
      }
    } catch {
      setAccepted(null);
      setNotice({ tone: "bad", text: "Could not check the key. Try again." });
    } finally {
      setBusy(null);
    }
  }

  function onDownload() {
    if (!config.name.trim() || !config.ownerId.trim()) {
      setNotice({ tone: "bad", text: "Save the KeyAuth application first." });
      return;
    }
    if (!isWindowsExePath(config.path)) {
      setNotice({ tone: "bad", text: "Set the program path to a local .exe, like C:\\Folder\\mainrev.exe." });
      return;
    }
    downloadLoader(config);
  }

  async function rotateHwid() {
    const id = await createBrowserHwid();
    rememberBrowserHwid(id);
    setHwid(id);
  }

  const file = programName(config.path);
  const plan = accepted ? subscriptionLine(accepted.subscriptions) : undefined;

  return (
    <div className="min-h-screen bg-bg text-fg">
      <div className="h-1 bg-primary" />
      <main className="mx-auto flex w-full max-w-xl flex-col gap-8 px-4 py-8 sm:py-14">
        <header className="flex flex-col gap-4">
          <div className="flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-xl bg-primary text-primary-fg">
              <KeyRound className="size-5" aria-hidden="true" />
            </span>
            <p className="font-display text-2xl leading-none">Latch</p>
          </div>
          <div className="flex flex-col gap-3">
            <h1 className="font-display text-4xl leading-tight">The key opens the program.</h1>
            <p className="max-w-prose text-base leading-relaxed text-muted">
              Latch asks for a KeyAuth license, locks it to one hardware id, and the Windows loader starts{" "}
              {file} only after KeyAuth accepts it.
            </p>
          </div>
        </header>

        {phase === "setup" ? (
          <section className="rounded-xl border border-border bg-surface p-5 sm:p-6">
            <h2 className="font-display text-2xl">Application</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              These three values come from your KeyAuth dashboard. They stay in this browser.
            </p>
            <form className="mt-6 flex flex-col gap-5" onSubmit={onSave}>
              <Field id="app-name" label="Application name">
                <input
                  id="app-name"
                  className={inputClass}
                  value={config.name}
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(event) => update({ name: event.target.value })}
                />
              </Field>
              <Field id="owner-id" label="Owner ID" hint="Account settings in KeyAuth. Usually 10 characters.">
                <input
                  id="owner-id"
                  className={inputClass}
                  value={config.ownerId}
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(event) => update({ ownerId: event.target.value })}
                />
              </Field>
              <Field id="app-version" label="Version" hint="Must match the version on the application, or init fails.">
                <input
                  id="app-version"
                  className={inputClass}
                  value={config.version}
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(event) => update({ version: event.target.value })}
                />
              </Field>
              <Field
                id="program-path"
                label="Program to start"
                hint="The loader starts this file. This page cannot start a program on your PC."
              >
                <input
                  id="program-path"
                  className={inputClass}
                  value={config.path}
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(event) => update({ path: event.target.value })}
                />
              </Field>
              <details>
                <summary className="text-sm text-muted">Advanced — application hash</summary>
                <div className="mt-4">
                  <Field
                    id="app-hash"
                    label="MD5 of the exe"
                    hint="Leave empty unless KeyAuth hash check is turned on."
                  >
                    <input
                      id="app-hash"
                      className={inputClass}
                      value={config.hash}
                      autoComplete="off"
                      spellCheck={false}
                      onChange={(event) => update({ hash: event.target.value })}
                    />
                  </Field>
                </div>
              </details>
              <div className="flex flex-col gap-3 sm:flex-row">
                <button
                  type="submit"
                  className="h-12 rounded-xl border border-border px-5 text-fg transition-opacity hover:opacity-90"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={onTest}
                  disabled={busy !== null}
                  className="h-12 rounded-xl bg-primary px-5 font-medium text-primary-fg transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  {busy === "test" ? "Checking…" : "Test connection"}
                </button>
              </div>
            <Notice notice={notice} />
            </form>
          </section>
        ) : (
          <section className="rounded-xl border border-border bg-surface p-5 sm:p-6">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h2 className="font-display text-2xl">License</h2>
                <p className="mt-2 truncate text-sm text-muted">
                  {config.name} · {config.version || "1.0"}
                </p>
              </div>
              <button
                type="button"
                className="h-11 shrink-0 rounded-xl border border-border px-4 text-sm text-fg"
                onClick={() => {
                  setPhase("setup");
                  setAccepted(null);
                }}
              >
                Edit
              </button>
            </div>

            {accepted ? (
              <div className="latch-rise mt-6 rounded-xl border border-primary bg-bg p-5">
                <div className="flex items-center gap-3">
                  <ShieldCheck className="size-6 text-primary" aria-hidden="true" />
                  <h3 className="font-display text-2xl">Key accepted</h3>
                </div>
                <dl className="mt-4 flex flex-col gap-2 text-sm">
                  {accepted.username ? (
                    <div className="flex justify-between gap-4">
                      <dt className="text-muted">User</dt>
                      <dd className="text-right">{accepted.username}</dd>
                    </div>
                  ) : null}
                  {plan ? (
                    <div className="flex justify-between gap-4">
                      <dt className="text-muted">Plan</dt>
                      <dd className="text-right">{plan}</dd>
                    </div>
                  ) : null}
                  <div className="flex justify-between gap-4">
                    <dt className="text-muted">Bound id</dt>
                    <dd className="max-w-[16rem] truncate text-right">{hwid}</dd>
                  </div>
                </dl>
                <p className="mt-4 text-sm leading-relaxed text-muted">
                  This browser cannot start {file}. Download the loader and run it on the PC that has the file.
                  KeyAuth has now locked this key to the id above. If that id is not the Windows account, open
                  Users in KeyAuth and reset HWID before the loader will be accepted.
                </p>
                <button
                  type="button"
                  className="mt-4 h-11 text-sm text-primary"
                  onClick={() => setAccepted(null)}
                >
                  Check another key
                </button>
              </div>
            ) : (
              <form className="mt-6 flex flex-col gap-5" onSubmit={onUnlock}>
                <Field id="license-key" label="License key">
                  <input
                    id="license-key"
                    className={inputClass}
                    value={licenseKey}
                    autoComplete="off"
                    spellCheck={false}
                    autoCapitalize="off"
                    onChange={(event) => setLicenseKey(event.target.value)}
                  />
                </Field>
                <Field
                  id="hwid"
                  label="Hardware id"
                  hint="The first successful login binds the key to this id. The Windows loader uses the Windows account SID instead, unless you paste that SID here."
                >
                  <input
                    id="hwid"
                    className={inputClass}
                    value={hwid}
                    autoComplete="off"
                    spellCheck={false}
                    onChange={(event) => {
                      setHwid(event.target.value);
                      rememberBrowserHwid(event.target.value);
                    }}
                  />
                </Field>
                <div className="flex flex-wrap gap-3">
                  <button type="button" className="h-11 text-sm text-muted" onClick={() => void rotateHwid()}>
                    New browser id
                  </button>
                  <button
                    type="button"
                    className="inline-flex h-11 items-center gap-2 text-sm text-muted"
                    onClick={() => void copyText(hwid, "hwid")}
                  >
                    <Copy className="size-4" aria-hidden="true" />
                    {copied === "hwid" ? "Copied" : "Copy id"}
                  </button>
                </div>
                {needCode ? (
                  <Field id="otp-code" label="2FA code">
                    <input
                      id="otp-code"
                      className={inputClass}
                      inputMode="numeric"
                      value={code}
                      autoComplete="one-time-code"
                      onChange={(event) => setCode(event.target.value)}
                    />
                  </Field>
                ) : null}
                <button
                  type="submit"
                  disabled={busy !== null}
                  className="h-12 rounded-xl bg-primary px-5 font-medium text-primary-fg transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  {busy === "check" ? "Checking…" : "Check key"}
                </button>
              </form>
            )}
            <Notice notice={notice} />

            <div className="mt-6 border-t border-border pt-6">
              <h3 className="font-display text-xl">Start {file}</h3>
              <p className="mt-2 break-all text-sm leading-relaxed text-muted">{config.path}</p>
              <p className="mt-3 text-sm leading-relaxed text-muted">
                Run the loader on Windows. It asks for the key, locks it to that Windows account, and starts the
                program. It does not download the file — the exe has to already be there.
              </p>
              <button
                type="button"
                onClick={onDownload}
                className="mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-border px-5 font-medium text-fg transition-opacity hover:opacity-90 sm:w-auto"
              >
                <Download className="size-4" aria-hidden="true" />
                Download Windows loader
              </button>
              <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center">
                <code className="block min-w-0 flex-1 break-all rounded-xl border border-border bg-raised px-4 py-3 text-sm">
                  {LOADER_RUN_COMMAND}
                </code>
                <button
                  type="button"
                  className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-border px-4 text-sm"
                  onClick={() => void copyText(LOADER_RUN_COMMAND, "command")}
                >
                  <Copy className="size-4" aria-hidden="true" />
                  {copied === "command" ? "Copied" : "Copy"}
                </button>
              </div>
            </div>
          </section>
        )}

        {panel ? (
          <p className="text-sm">
            <a className="text-primary underline underline-offset-4" href={panel} target="_blank" rel="noreferrer">
              Customer panel
            </a>
          </p>
        ) : null}

        <section className="rounded-xl border border-border bg-surface p-5 sm:p-6">
          <h2 className="font-display text-2xl">Set up KeyAuth</h2>
          <ol className="mt-4 flex list-decimal flex-col gap-3 pl-5 text-sm leading-relaxed text-muted">
            <li>
              <span className="text-fg">Create the application.</span> Sign in at{" "}
              <a
                className="text-primary underline underline-offset-4"
                href="https://keyauth.cc/app/"
                target="_blank"
                rel="noreferrer"
              >
                keyauth.cc
              </a>{" "}
              and add an application. Set its version to the same value you enter here. Start with 1.0.
            </li>
            <li>
              <span className="text-fg">Turn on HWID lock</span> in the application settings. Leave the minimum
              hardware-id length at the default, or set it to 20 or less so both the browser id and a Windows SID
              fit.
            </li>
            <li>
              <span className="text-fg">Add a subscription</span> named default if you do not have one, then create
              a license. A mask like REV-******-****** works. Set how long the key lasts.
            </li>
            <li>
              <span className="text-fg">Copy the application name and your owner ID</span> into Latch. Owner ID is
              on the account page. You do not need the seller key.
            </li>
            <li>
              <span className="text-fg">Put {file} on the PC</span> at the program path. Test the connection here,
              then download the loader and run it there.
            </li>
            <li>
              <span className="text-fg">The first good login binds the key.</span> A different machine is rejected
              until you reset HWID under Users. If you already have a loader script, send it and the hardware id
              can be matched to it.
            </li>
          </ol>
        </section>
      </main>
    </div>
  );
}
