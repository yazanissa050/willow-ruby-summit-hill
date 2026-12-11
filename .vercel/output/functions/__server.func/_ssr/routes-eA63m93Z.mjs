import { i as __toESM } from "../_runtime.mjs";
import { U as isRedirect, b as require_jsx_runtime, q as require_react, y as useRouter } from "../_libs/@tanstack/react-router+[...].mjs";
import { n as TSS_SERVER_FUNCTION, r as getServerFnById, t as createServerFn } from "./ssr.mjs";
import { i as string, r as object } from "../_libs/zod.mjs";
import { a as Copy, i as Download, n as ShieldCheck, r as KeyRound } from "../_libs/lucide-react.mjs";
//#region node_modules/.nitro/vite/services/ssr/assets/routes-eA63m93Z.js
var import_react = /* @__PURE__ */ __toESM(require_react());
var import_jsx_runtime = require_jsx_runtime();
function useServerFn(serverFn) {
	const router = useRouter();
	return import_react.useCallback(async (...args) => {
		try {
			const res = await serverFn(...args);
			if (isRedirect(res)) throw res;
			return res;
		} catch (err) {
			if (isRedirect(err)) {
				err.options._fromLocation = router.stores.location.get();
				return router.navigate(router.resolveRedirect(err).options);
			}
			throw err;
		}
	}, [router, serverFn]);
}
var HWID_KEY = "latch-browser-hwid";
function storedBrowserHwid() {
	try {
		const value = localStorage.getItem(HWID_KEY);
		return value && value.trim().length >= 8 ? value : null;
	} catch {
		return null;
	}
}
async function createBrowserHwid() {
	const raw = [
		navigator.userAgent,
		navigator.language,
		String(screen.width),
		String(screen.height),
		String(screen.colorDepth),
		Intl.DateTimeFormat().resolvedOptions().timeZone,
		String(navigator.hardwareConcurrency ?? ""),
		crypto.randomUUID()
	].join("|");
	const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
	return `browser-${Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("").slice(0, 40)}`;
}
function rememberBrowserHwid(value) {
	try {
		localStorage.setItem(HWID_KEY, value);
	} catch {}
}
var createSsrRpc = (functionId) => {
	const url = "/_serverFn/" + functionId;
	const serverFnMeta = { id: functionId };
	const fn = async (...args) => {
		return (await getServerFnById(functionId, { origin: "server" }))(...args);
	};
	return Object.assign(fn, {
		url,
		serverFnMeta,
		[TSS_SERVER_FUNCTION]: true
	});
};
var appSchema = object({
	name: string().trim().min(1).max(64),
	ownerId: string().trim().min(1).max(32),
	version: string().trim().min(1).max(16),
	hash: string().trim().max(128).optional()
});
var unlockSchema = appSchema.extend({
	key: string().trim().min(1).max(70),
	hwid: string().trim().min(8).max(256),
	code: string().trim().max(8).optional()
});
var testConnection = createServerFn({ method: "POST" }).validator((input) => appSchema.parse(input)).handler(createSsrRpc("3718a1cd3f168ec770ca1a8320a703999b82c142378966ebce0d304a1aaaf53f"));
var unlockLicense = createServerFn({ method: "POST" }).validator((input) => unlockSchema.parse(input)).handler(createSsrRpc("077e2ea8e3d75f8c933e86d79074e50bff62247a6e3f325637f20cf06bc86d64"));
var DEFAULT_PROGRAM_PATH = "C:\\ProgramData\\Microsoft\\Windows\\app\\mainrev.exe";
var LOADER_RUN_COMMAND = "powershell -NoProfile -ExecutionPolicy Bypass -File .\\latch-loader.ps1";
function isWindowsExePath(path) {
	return /^[A-Za-z]:\\.+\.exe$/i.test(path.trim());
}
function psQuote(value) {
	return `'${value.replace(/'/g, "''")}'`;
}
function clean(value) {
	return value.replace(/[\u0000-\u001F\u007F]/g, "").trim();
}
function buildLoaderScript(config) {
	const name = psQuote(clean(config.name));
	const ownerId = psQuote(clean(config.ownerId));
	const version = psQuote(clean(config.version) || "1.0");
	const hash = psQuote(clean(config.hash));
	const exe = psQuote(clean(config.path));
	return [
		"# Latch loader",
		"# Checks a KeyAuth license, locks it to this Windows account, then starts the program.",
		"# powershell -NoProfile -ExecutionPolicy Bypass -File .\\latch-loader.ps1",
		"$ErrorActionPreference = 'Stop'",
		`$Name = ${name}`,
		`$OwnerId = ${ownerId}`,
		`$Version = ${version}`,
		`$Hash = ${hash}`,
		`$Exe = ${exe}`,
		"$Api = \"https://keyauth.win/api/1.3/\"",
		"",
		"function Fail([string]$Message) {",
		"  Write-Host $Message",
		"  exit 1",
		"}",
		"",
		"function Get-LatchHwid {",
		"  try {",
		"    $sid = [System.Security.Principal.WindowsIdentity]::GetCurrent().User.Value",
		"  } catch {",
		"    Fail \"Could not read the Windows account id.\"",
		"  }",
		"  if ([string]::IsNullOrWhiteSpace($sid)) {",
		"    Fail \"Could not read the Windows account id.\"",
		"  }",
		"  return $sid",
		"}",
		"",
		"function Invoke-KeyAuth([hashtable]$Fields) {",
		"  try {",
		"    $resp = Invoke-WebRequest -Method Post -Uri $Api -Body $Fields -ContentType 'application/x-www-form-urlencoded' -TimeoutSec 20 -UseBasicParsing",
		"  } catch {",
		"    Fail \"Could not reach KeyAuth.\"",
		"  }",
		"  $text = [string]$resp.Content",
		"  if ($text.Trim() -eq 'KeyAuth_Invalid') { return 'KeyAuth_Invalid' }",
		"  try { return $text | ConvertFrom-Json } catch {",
		"    Fail \"KeyAuth returned an unreadable response.\"",
		"  }",
		"}",
		"",
		"function Get-Message($Response) {",
		"  if ($Response -eq 'KeyAuth_Invalid') {",
		"    return \"This application does not exist. Check the name and owner ID.\"",
		"  }",
		"  if ($null -ne $Response.message -and -not [string]::IsNullOrWhiteSpace([string]$Response.message)) {",
		"    return [string]$Response.message",
		"  }",
		"  return \"KeyAuth rejected the request.\"",
		"}",
		"",
		"function Test-Ok($Response) {",
		"  if ($null -eq $Response -or $Response -is [string]) { return $false }",
		"  return ($Response.success -eq $true)",
		"}",
		"",
		"if ($Exe -notmatch '^[A-Za-z]:\\\\.+\\.exe$') {",
		"  Fail \"Program path must be a local .exe file.\"",
		"}",
		"",
		"$Key = (Read-Host \"License key\").Trim()",
		"if ([string]::IsNullOrWhiteSpace($Key)) { Fail \"Enter a license key.\" }",
		"",
		"$Hwid = Get-LatchHwid",
		"Write-Host \"Hardware id: $Hwid\"",
		"",
		"$InitBody = @{ type = 'init'; name = $Name; ownerid = $OwnerId; version = $Version }",
		"if (-not [string]::IsNullOrWhiteSpace($Hash)) { $InitBody.hash = $Hash }",
		"$Init = Invoke-KeyAuth $InitBody",
		"if (-not (Test-Ok $Init)) { Fail (Get-Message $Init) }",
		"if ([string]::IsNullOrWhiteSpace([string]$Init.sessionid)) {",
		"  Fail \"KeyAuth did not return a session.\"",
		"}",
		"",
		"$LicBody = @{ type = 'license'; name = $Name; ownerid = $OwnerId; sessionid = [string]$Init.sessionid; key = $Key; hwid = $Hwid }",
		"$Lic = Invoke-KeyAuth $LicBody",
		"if (-not (Test-Ok $Lic)) {",
		"  $Message = Get-Message $Lic",
		"  if ($Message -match '2fa') {",
		"    $Code = (Read-Host \"2FA code\").Trim()",
		"    $LicBody.code = $Code",
		"    $Lic = Invoke-KeyAuth $LicBody",
		"    if (-not (Test-Ok $Lic)) { Fail (Get-Message $Lic) }",
		"  } else {",
		"    Fail $Message",
		"  }",
		"}",
		"",
		"if (-not (Test-Path -LiteralPath $Exe)) {",
		"  Fail \"License accepted, but the program is not at $Exe\"",
		"}",
		"",
		"$Dir = Split-Path -Parent $Exe",
		"try {",
		"  Start-Process -FilePath $Exe -WorkingDirectory $Dir",
		"} catch {",
		"  Fail \"License accepted, but the program did not start.\"",
		"}",
		"Write-Host \"License accepted. Started the program.\"",
		""
	].join("\r\n");
}
function downloadLoader(config) {
	const script = buildLoaderScript(config);
	const blob = new Blob(["﻿" + script], { type: "text/plain;charset=utf-8" });
	const url = URL.createObjectURL(blob);
	const anchor = document.createElement("a");
	anchor.href = url;
	anchor.download = "latch-loader.ps1";
	document.body.appendChild(anchor);
	anchor.click();
	anchor.remove();
	URL.revokeObjectURL(url);
}
var STORAGE_KEY = "latch-config";
var EMPTY = {
	name: "",
	ownerId: "",
	version: "1.0",
	hash: "",
	path: DEFAULT_PROGRAM_PATH
};
function readConfig() {
	try {
		const raw = localStorage.getItem(STORAGE_KEY);
		if (!raw) return null;
		const parsed = JSON.parse(raw);
		if (!parsed || typeof parsed !== "object") return null;
		const record = parsed;
		return {
			name: typeof record.name === "string" ? record.name : "",
			ownerId: typeof record.ownerId === "string" ? record.ownerId : "",
			version: typeof record.version === "string" && record.version ? record.version : "1.0",
			hash: typeof record.hash === "string" ? record.hash : "",
			path: typeof record.path === "string" && record.path ? record.path : DEFAULT_PROGRAM_PATH
		};
	} catch {
		return null;
	}
}
function saveConfig(config) {
	localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
}
function programName(path) {
	const parts = path.split("\\");
	return parts[parts.length - 1] || "the program";
}
function formatExpiry(raw) {
	if (!raw) return void 0;
	const value = Number(raw);
	if (!Number.isFinite(value) || value <= 0) return void 0;
	const ms = value > 1e10 ? value : value * 1e3;
	return new Intl.DateTimeFormat(void 0, {
		dateStyle: "medium",
		timeStyle: "short"
	}).format(new Date(ms));
}
function subscriptionLine(subscriptions) {
	if (!subscriptions || subscriptions.length === 0) return void 0;
	return subscriptions.map((entry) => {
		const expiry = formatExpiry(entry.expiry);
		return expiry ? `${entry.name} until ${expiry}` : entry.name;
	}).join(", ");
}
function Field({ id, label, hint, children }) {
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("label", {
		htmlFor: id,
		className: "block",
		children: [
			/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "mb-2 block text-sm text-muted",
				children: label
			}),
			children,
			hint ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
				className: "mt-2 block text-sm text-muted",
				children: hint
			}) : null
		]
	});
}
function Notice({ notice }) {
	if (!notice) return null;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
		className: "mt-4 text-sm leading-relaxed",
		role: "status",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
			className: "text-primary",
			children: notice.tone === "good" ? "Accepted. " : "Not yet. "
		}), notice.text]
	});
}
var inputClass = "h-12 w-full rounded-xl border border-border bg-raised px-4 text-fg outline-none placeholder:text-muted";
function LatchGate() {
	const testConnectionFn = useServerFn(testConnection);
	const unlockFn = useServerFn(unlockLicense);
	const [phase, setPhase] = (0, import_react.useState)("setup");
	const [config, setConfig] = (0, import_react.useState)(EMPTY);
	const [hwid, setHwid] = (0, import_react.useState)("");
	const [licenseKey, setLicenseKey] = (0, import_react.useState)("");
	const [code, setCode] = (0, import_react.useState)("");
	const [needCode, setNeedCode] = (0, import_react.useState)(false);
	const [busy, setBusy] = (0, import_react.useState)(null);
	const [notice, setNotice] = (0, import_react.useState)(null);
	const [accepted, setAccepted] = (0, import_react.useState)(null);
	const [panel, setPanel] = (0, import_react.useState)();
	const [copied, setCopied] = (0, import_react.useState)(null);
	(0, import_react.useEffect)(() => {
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
		createBrowserHwid().then((id) => {
			rememberBrowserHwid(id);
			setHwid(id);
		});
	}, []);
	function update(partial) {
		setConfig((current) => ({
			...current,
			...partial
		}));
	}
	function persist(next) {
		saveConfig(next);
		setConfig(next);
	}
	async function copyText(value, which) {
		try {
			await navigator.clipboard.writeText(value);
			setCopied(which);
			window.setTimeout(() => setCopied((current) => current === which ? null : current), 1500);
		} catch {
			setNotice({
				tone: "bad",
				text: "Could not copy. Select the text and copy it manually."
			});
		}
	}
	async function onTest() {
		const next = {
			...config,
			name: config.name.trim(),
			ownerId: config.ownerId.trim(),
			version: config.version.trim() || "1.0",
			hash: config.hash.trim(),
			path: config.path.trim() || "C:\\ProgramData\\Microsoft\\Windows\\app\\mainrev.exe"
		};
		if (!next.name || !next.ownerId) {
			setNotice({
				tone: "bad",
				text: "Enter the application name and owner ID from KeyAuth."
			});
			return;
		}
		persist(next);
		setBusy("test");
		setNotice(null);
		setAccepted(null);
		try {
			const result = await testConnectionFn({ data: {
				name: next.name,
				ownerId: next.ownerId,
				version: next.version,
				hash: next.hash || void 0
			} });
			if (result.ok) {
				setPanel(result.panel);
				const counts = [result.users && `${result.users} users`, result.keys && `${result.keys} keys`].filter(Boolean).join(", ");
				setNotice({
					tone: "good",
					text: counts ? `Connected. ${counts}.` : "Connected to KeyAuth."
				});
				setPhase("gate");
			} else setNotice({
				tone: "bad",
				text: result.message
			});
		} catch {
			setNotice({
				tone: "bad",
				text: "Could not check the application. Try again."
			});
		} finally {
			setBusy(null);
		}
	}
	function onSave(event) {
		event.preventDefault();
		const next = {
			...config,
			name: config.name.trim(),
			ownerId: config.ownerId.trim(),
			version: config.version.trim() || "1.0",
			hash: config.hash.trim(),
			path: config.path.trim() || "C:\\ProgramData\\Microsoft\\Windows\\app\\mainrev.exe"
		};
		if (!next.name || !next.ownerId) {
			setNotice({
				tone: "bad",
				text: "Enter the application name and owner ID from KeyAuth."
			});
			return;
		}
		persist(next);
		setNotice(null);
		setPhase("gate");
	}
	async function onUnlock(event) {
		event.preventDefault();
		const key = licenseKey.trim();
		const hardware = hwid.trim();
		if (!key) {
			setNotice({
				tone: "bad",
				text: "Enter a license key."
			});
			return;
		}
		if (hardware.length < 8) {
			setNotice({
				tone: "bad",
				text: "Hardware id must be at least 8 characters."
			});
			return;
		}
		rememberBrowserHwid(hardware);
		setBusy("check");
		setNotice(null);
		try {
			const result = await unlockFn({ data: {
				name: config.name.trim(),
				ownerId: config.ownerId.trim(),
				version: config.version.trim() || "1.0",
				hash: config.hash.trim() || void 0,
				key,
				hwid: hardware,
				code: code.trim() || void 0
			} });
			if (result.ok) {
				setAccepted(result);
				setPanel(result.panel ?? panel);
				setNotice(null);
				setNeedCode(false);
			} else {
				setAccepted(null);
				setNeedCode(/2fa/i.test(result.message));
				setNotice({
					tone: "bad",
					text: result.message
				});
			}
		} catch {
			setAccepted(null);
			setNotice({
				tone: "bad",
				text: "Could not check the key. Try again."
			});
		} finally {
			setBusy(null);
		}
	}
	function onDownload() {
		if (!config.name.trim() || !config.ownerId.trim()) {
			setNotice({
				tone: "bad",
				text: "Save the KeyAuth application first."
			});
			return;
		}
		if (!isWindowsExePath(config.path)) {
			setNotice({
				tone: "bad",
				text: "Set the program path to a local .exe, like C:\\Folder\\mainrev.exe."
			});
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
	const plan = accepted ? subscriptionLine(accepted.subscriptions) : void 0;
	return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
		className: "min-h-screen bg-bg text-fg",
		children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", { className: "h-1 bg-primary" }), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("main", {
			className: "mx-auto flex w-full max-w-xl flex-col gap-8 px-4 py-8 sm:py-14",
			children: [
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("header", {
					className: "flex flex-col gap-4",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex items-center gap-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
							className: "grid size-11 place-items-center rounded-xl bg-primary text-primary-fg",
							children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(KeyRound, {
								className: "size-5",
								"aria-hidden": "true"
							})
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "font-display text-2xl leading-none",
							children: "Latch"
						})]
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
						className: "flex flex-col gap-3",
						children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h1", {
							className: "font-display text-4xl leading-tight",
							children: "The key opens the program."
						}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
							className: "max-w-prose text-base leading-relaxed text-muted",
							children: [
								"Latch asks for a KeyAuth license, locks it to one hardware id, and the Windows loader starts",
								" ",
								file,
								" only after KeyAuth accepts it."
							]
						})]
					})]
				}),
				phase === "setup" ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
					className: "rounded-xl border border-border bg-surface p-5 sm:p-6",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
							className: "font-display text-2xl",
							children: "Application"
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
							className: "mt-2 text-sm leading-relaxed text-muted",
							children: "These three values come from your KeyAuth dashboard. They stay in this browser."
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
							className: "mt-6 flex flex-col gap-5",
							onSubmit: onSave,
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, {
									id: "app-name",
									label: "Application name",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										id: "app-name",
										className: inputClass,
										value: config.name,
										autoComplete: "off",
										spellCheck: false,
										onChange: (event) => update({ name: event.target.value })
									})
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, {
									id: "owner-id",
									label: "Owner ID",
									hint: "Account settings in KeyAuth. Usually 10 characters.",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										id: "owner-id",
										className: inputClass,
										value: config.ownerId,
										autoComplete: "off",
										spellCheck: false,
										onChange: (event) => update({ ownerId: event.target.value })
									})
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, {
									id: "app-version",
									label: "Version",
									hint: "Must match the version on the application, or init fails.",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										id: "app-version",
										className: inputClass,
										value: config.version,
										autoComplete: "off",
										spellCheck: false,
										onChange: (event) => update({ version: event.target.value })
									})
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, {
									id: "program-path",
									label: "Program to start",
									hint: "The loader starts this file. This page cannot start a program on your PC.",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										id: "program-path",
										className: inputClass,
										value: config.path,
										autoComplete: "off",
										spellCheck: false,
										onChange: (event) => update({ path: event.target.value })
									})
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("details", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("summary", {
									className: "text-sm text-muted",
									children: "Advanced — application hash"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("div", {
									className: "mt-4",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, {
										id: "app-hash",
										label: "MD5 of the exe",
										hint: "Leave empty unless KeyAuth hash check is turned on.",
										children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
											id: "app-hash",
											className: inputClass,
											value: config.hash,
											autoComplete: "off",
											spellCheck: false,
											onChange: (event) => update({ hash: event.target.value })
										})
									})
								})] }),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex flex-col gap-3 sm:flex-row",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "submit",
										className: "h-12 rounded-xl border border-border px-5 text-fg transition-opacity hover:opacity-90",
										children: "Save"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										onClick: onTest,
										disabled: busy !== null,
										className: "h-12 rounded-xl bg-primary px-5 font-medium text-primary-fg transition-opacity hover:opacity-90 disabled:opacity-50",
										children: busy === "test" ? "Checking…" : "Test connection"
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Notice, { notice })
							]
						})
					]
				}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
					className: "rounded-xl border border-border bg-surface p-5 sm:p-6",
					children: [
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "flex items-start justify-between gap-4",
							children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
								className: "min-w-0",
								children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
									className: "font-display text-2xl",
									children: "License"
								}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
									className: "mt-2 truncate text-sm text-muted",
									children: [
										config.name,
										" · ",
										config.version || "1.0"
									]
								})]
							}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
								type: "button",
								className: "h-11 shrink-0 rounded-xl border border-border px-4 text-sm text-fg",
								onClick: () => {
									setPhase("setup");
									setAccepted(null);
								},
								children: "Edit"
							})]
						}),
						accepted ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "latch-rise mt-6 rounded-xl border border-primary bg-bg p-5",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex items-center gap-3",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(ShieldCheck, {
										className: "size-6 text-primary",
										"aria-hidden": "true"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("h3", {
										className: "font-display text-2xl",
										children: "Key accepted"
									})]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("dl", {
									className: "mt-4 flex flex-col gap-2 text-sm",
									children: [
										accepted.username ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex justify-between gap-4",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", {
												className: "text-muted",
												children: "User"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", {
												className: "text-right",
												children: accepted.username
											})]
										}) : null,
										plan ? /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex justify-between gap-4",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", {
												className: "text-muted",
												children: "Plan"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", {
												className: "text-right",
												children: plan
											})]
										}) : null,
										/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
											className: "flex justify-between gap-4",
											children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("dt", {
												className: "text-muted",
												children: "Bound id"
											}), /* @__PURE__ */ (0, import_jsx_runtime.jsx)("dd", {
												className: "max-w-[16rem] truncate text-right",
												children: hwid
											})]
										})
									]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("p", {
									className: "mt-4 text-sm leading-relaxed text-muted",
									children: [
										"This browser cannot start ",
										file,
										". Download the loader and run it on the PC that has the file. KeyAuth has now locked this key to the id above. If that id is not the Windows account, open Users in KeyAuth and reset HWID before the loader will be accepted."
									]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "button",
									className: "mt-4 h-11 text-sm text-primary",
									onClick: () => setAccepted(null),
									children: "Check another key"
								})
							]
						}) : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("form", {
							className: "mt-6 flex flex-col gap-5",
							onSubmit: onUnlock,
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, {
									id: "license-key",
									label: "License key",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										id: "license-key",
										className: inputClass,
										value: licenseKey,
										autoComplete: "off",
										spellCheck: false,
										autoCapitalize: "off",
										onChange: (event) => setLicenseKey(event.target.value)
									})
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, {
									id: "hwid",
									label: "Hardware id",
									hint: "The first successful login binds the key to this id. The Windows loader uses the Windows account SID instead, unless you paste that SID here.",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										id: "hwid",
										className: inputClass,
										value: hwid,
										autoComplete: "off",
										spellCheck: false,
										onChange: (event) => {
											setHwid(event.target.value);
											rememberBrowserHwid(event.target.value);
										}
									})
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "flex flex-wrap gap-3",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
										type: "button",
										className: "h-11 text-sm text-muted",
										onClick: () => void rotateHwid(),
										children: "New browser id"
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										className: "inline-flex h-11 items-center gap-2 text-sm text-muted",
										onClick: () => void copyText(hwid, "hwid"),
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Copy, {
											className: "size-4",
											"aria-hidden": "true"
										}), copied === "hwid" ? "Copied" : "Copy id"]
									})]
								}),
								needCode ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)(Field, {
									id: "otp-code",
									label: "2FA code",
									children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("input", {
										id: "otp-code",
										className: inputClass,
										inputMode: "numeric",
										value: code,
										autoComplete: "one-time-code",
										onChange: (event) => setCode(event.target.value)
									})
								}) : null,
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("button", {
									type: "submit",
									disabled: busy !== null,
									className: "h-12 rounded-xl bg-primary px-5 font-medium text-primary-fg transition-opacity hover:opacity-90 disabled:opacity-50",
									children: busy === "check" ? "Checking…" : "Check key"
								})
							]
						}),
						/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Notice, { notice }),
						/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
							className: "mt-6 border-t border-border pt-6",
							children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("h3", {
									className: "font-display text-xl",
									children: ["Start ", file]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "mt-2 break-all text-sm leading-relaxed text-muted",
									children: config.path
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
									className: "mt-3 text-sm leading-relaxed text-muted",
									children: "Run the loader on Windows. It asks for the key, locks it to that Windows account, and starts the program. It does not download the file — the exe has to already be there."
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
									type: "button",
									onClick: onDownload,
									className: "mt-4 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl border border-border px-5 font-medium text-fg transition-opacity hover:opacity-90 sm:w-auto",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Download, {
										className: "size-4",
										"aria-hidden": "true"
									}), "Download Windows loader"]
								}),
								/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", {
									className: "mt-4 flex flex-col gap-2 sm:flex-row sm:items-center",
									children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("code", {
										className: "block min-w-0 flex-1 break-all rounded-xl border border-border bg-raised px-4 py-3 text-sm",
										children: LOADER_RUN_COMMAND
									}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("button", {
										type: "button",
										className: "inline-flex h-12 items-center justify-center gap-2 rounded-xl border border-border px-4 text-sm",
										onClick: () => void copyText(LOADER_RUN_COMMAND, "command"),
										children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)(Copy, {
											className: "size-4",
											"aria-hidden": "true"
										}), copied === "command" ? "Copied" : "Copy"]
									})]
								})
							]
						})
					]
				}),
				panel ? /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", {
					className: "text-sm",
					children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("a", {
						className: "text-primary underline underline-offset-4",
						href: panel,
						target: "_blank",
						rel: "noreferrer",
						children: "Customer panel"
					})
				}) : null,
				/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", {
					className: "rounded-xl border border-border bg-surface p-5 sm:p-6",
					children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("h2", {
						className: "font-display text-2xl",
						children: "Set up KeyAuth"
					}), /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("ol", {
						className: "mt-4 flex list-decimal flex-col gap-3 pl-5 text-sm leading-relaxed text-muted",
						children: [
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: [
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
									className: "text-fg",
									children: "Create the application."
								}),
								" Sign in at",
								" ",
								/* @__PURE__ */ (0, import_jsx_runtime.jsx)("a", {
									className: "text-primary underline underline-offset-4",
									href: "https://keyauth.cc/app/",
									target: "_blank",
									rel: "noreferrer",
									children: "keyauth.cc"
								}),
								" ",
								"and add an application. Set its version to the same value you enter here. Start with 1.0."
							] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-fg",
								children: "Turn on HWID lock"
							}), " in the application settings. Leave the minimum hardware-id length at the default, or set it to 20 or less so both the browser id and a Windows SID fit."] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-fg",
								children: "Add a subscription"
							}), " named default if you do not have one, then create a license. A mask like REV-******-****** works. Set how long the key lasts."] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-fg",
								children: "Copy the application name and your owner ID"
							}), " into Latch. Owner ID is on the account page. You do not need the seller key."] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", {
								className: "text-fg",
								children: [
									"Put ",
									file,
									" on the PC"
								]
							}), " at the program path. Test the connection here, then download the loader and run it there."] }),
							/* @__PURE__ */ (0, import_jsx_runtime.jsxs)("li", { children: [/* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {
								className: "text-fg",
								children: "The first good login binds the key."
							}), " A different machine is rejected until you reset HWID under Users. If you already have a loader script, send it and the hardware id can be matched to it."] })
						]
					})]
				})
			]
		})]
	});
}
var SplitComponent = LatchGate;
//#endregion
export { SplitComponent as component };
