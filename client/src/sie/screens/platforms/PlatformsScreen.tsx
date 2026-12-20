import { arDigits } from "../../copy/ar";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocation, useSearch } from "wouter";
import { ArrowLeft, Check, Eye, EyeOff, ExternalLink, KeyRound, LockKeyhole, Pencil, ShieldCheck, Trash2, Unlink } from "lucide-react";
import type { PlatformCredentialView, PlatformView } from "@core/platforms";
import { useBootstrap, useViewer } from "../../core/hooks";
import {
  connectPlatform,
  createCredential,
  deleteCredential,
  disconnectPlatform,
  fetchPlatforms,
  getPlatformReadState,
  markPlatformsStepDone,
  clearPlatformReadState,
  openPlatformOnDevice,
  platformsStepDone,
  reportPlatformBlocked,
  updateCredential,
  type PlatformsSnapshot,
} from "../../core/platforms";
import {
  deleteDeviceCredential,
  hasDeviceCredential,
  saveDeviceCredential,
} from "../../core/deviceVault";
import { Button, ErrorState, Sheet, Skeleton } from "../../primitives";
import { AppShell } from "../../shell/AppShell";
import styles from "./PlatformsScreen.module.css";

const QUERY_KEY = ["sie", "platforms"] as const;

function PlatformMark({ label }: { label: string }) {
  return (
    <span className={styles.mark} aria-hidden="true">
      {label.slice(0, 1)}
    </span>
  );
}

function StatusChip({ connected }: { connected: boolean }) {
  return (
    <span className={styles.status} data-on={connected ? "true" : "false"}>
      {connected ? <Check size={13} strokeWidth={2.2} aria-hidden="true" /> : null}
      {connected ? "متصل" : "مش متصل"}
    </span>
  );
}

function FieldError({ children }: { children: React.ReactNode }) {
  return (
    <p className={styles.fieldError} role="alert">
      {children}
    </p>
  );
}

export default function PlatformsScreen() {
  const { data: snapshot } = useBootstrap();
  const { data: viewer } = useViewer();
  const [, setLocation] = useLocation();
  const search = useSearch();
  const queryClient = useQueryClient();
  const rootRef = useRef<HTMLDivElement>(null);

  const firstRun = useMemo(() => new URLSearchParams(search).get("first") === "1", [search]);
  const signedIn = Boolean(viewer?.authenticated);

  const platformsQuery = useQuery<PlatformsSnapshot>({
    queryKey: QUERY_KEY,
    queryFn: fetchPlatforms,
    enabled: signedIn,
    retry: 0,
    staleTime: 15_000,
  });

  const data = platformsQuery.data;

  // Shared credential form: one number and one password for several platforms.
  // The password never leaves this device: it goes to the device vault below,
  // and only the label and the number (which the worker masks) are sent.
  const [identifier, setIdentifier] = useState("");
  const [secret, setSecret] = useState("");
  const [label, setLabel] = useState("");
  const [showSecret, setShowSecret] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [formError, setFormError] = useState<string | null>(null);

  const [connectTarget, setConnectTarget] = useState<PlatformView | null>(null);
  const [editing, setEditing] = useState<PlatformCredentialView | null>(null);
  const [deleting, setDeleting] = useState<PlatformCredentialView | null>(null);
  const [readTick, setReadTick] = useState(0);

  const applySnapshot = (next: PlatformsSnapshot) => {
    queryClient.setQueryData(QUERY_KEY, next);
  };

  const createMutation = useMutation({
    mutationFn: createCredential,
    onSuccess: (next, variables) => {
      applySnapshot(next);
      const credentialId = (next as PlatformsSnapshot & { credentialId?: string }).credentialId;
      if (credentialId) saveDeviceCredential(credentialId, { identifier: variables.identifier, secret });
      setIdentifier("");
      setSecret("");
      setLabel("");
      setSelected([]);
      setFormError(null);
      markPlatformsStepDone();
    },
    onError: (error: Error) => setFormError(error.message),
  });

  const connectMutation = useMutation({
    // The password is part of the local input so the device vault can keep it,
    // and it is dropped before anything leaves this device: connectPlatform
    // builds its own payload field by field.
    mutationFn: (input: {
      platformKey: string;
      credentialId?: string;
      label?: string;
      identifier?: string;
      secret?: string;
    }) => connectPlatform(input),
    onSuccess: (next, variables) => {
      // The password stays here: the worker never receives it, so the device
      // vault is the only place it can go.
      if (variables.secret && variables.identifier) {
        const credentialId = next.platforms.find((p) => p.key === variables.platformKey)?.credentialId;
        if (credentialId) {
          saveDeviceCredential(credentialId, { identifier: variables.identifier, secret: variables.secret });
        }
      }
      applySnapshot(next);
      setConnectTarget(null);
      markPlatformsStepDone();
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: disconnectPlatform,
    onSuccess: applySnapshot,
  });

  const updateMutation = useMutation({
    mutationFn: (input: { id: string; patch: { label?: string; identifier?: string }; secret?: string }) =>
      updateCredential(input.id, input.patch),
    onSuccess: (next, variables) => {
      applySnapshot(next);
      if (variables.secret) {
        saveDeviceCredential(variables.id, {
          identifier: variables.patch.identifier ?? "",
          secret: variables.secret,
        });
      }
      setEditing(null);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteCredential,
    onSuccess: (next, credentialId) => {
      deleteDeviceCredential(credentialId);
      applySnapshot(next);
      setDeleting(null);
    },
  });

  // A student who already has connections is past this step, even on a new device.
  useEffect(() => {
    if (data && data.credentials.length > 0) markPlatformsStepDone();
  }, [data]);

  // Nothing connected yet: everything unconnected is preselected, so one form
  // covers every platform he studies on.
  useEffect(() => {
    if (!data || selected.length > 0) return;
    const open = data.platforms.filter((p) => !p.connected).map((p) => p.key);
    if (open.length > 0) setSelected(open);
  }, [data, selected.length]);

  const unconnected = data?.platforms.filter((p) => !p.connected) ?? [];
  const connectedCount = data ? data.platforms.filter((p) => p.connected).length : 0;
  const total = data?.platforms.length ?? 0;

  const toggleSelected = (key: string) => {
    setSelected((current) => (current.includes(key) ? current.filter((k) => k !== key) : [...current, key]));
  };

  const submitShared = (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    if (!identifier.trim()) {
      setFormError("اكتب الرقم أو البريد اللي بتدخل بيه على المنصات");
      return;
    }
    if (secret.length < 4) {
      setFormError("اكتب كلمة المرور كاملة");
      return;
    }
    createMutation.mutate({
      identifier: identifier.trim(),
      label: label.trim() || undefined,
      platformKeys: selected,
    });
  };

  const finish = () => {
    markPlatformsStepDone();
    setLocation("/");
  };

  const renderGate = () => {
    if (viewer?.accountService === "unavailable") {
      return (
        <section className={styles.gate} data-entrance="true">
          <span className={styles.gateIcon} aria-hidden="true">
            <LockKeyhole size={22} strokeWidth={1.6} />
          </span>
          <h2 className={styles.gateTitle}>بيانات المنصات محتاجة حساب على السيرفر</h2>
          <p className={styles.gateBody}>
            الحساب اللي على الجهاز ده مش متوصل بقاعدة بيانات، فمفيش مكان آمن نحفظ فيه
            بيانات منصاتك. باقي التطبيق شغال عادي.
          </p>
          <Button variant="primary" fullWidth onClick={() => setLocation("/")}>
            رجوع للخطة
            <ArrowLeft size={18} strokeWidth={1.8} />
          </Button>
        </section>
      );
    }

    return (
      <section className={styles.gate} data-entrance="true">
        <span className={styles.gateIcon} aria-hidden="true">
          <LockKeyhole size={22} strokeWidth={1.6} />
        </span>
        <h2 className={styles.gateTitle}>بيانات المنصات بتتحفظ في حسابك</h2>
        <p className={styles.gateBody}>
          سجّل دخولك الأول، وبعدها تربط منصاتك مرة واحدة. مش بنحتفظ بأي باسورد على الجهاز.
        </p>
        <Button variant="primary" fullWidth onClick={() => setLocation("/account")}>
          تسجيل الدخول
          <ArrowLeft size={18} strokeWidth={1.8} />
        </Button>
      </section>
    );
  };

  const renderBody = () => {
    if (!signedIn) return renderGate();

    if (platformsQuery.isLoading) return <Skeleton variant="list" />;

    if (platformsQuery.isError || !data) {
      const message =
        platformsQuery.error instanceof Error
          ? platformsQuery.error.message
          : "مش قادرين نجيب منصاتك دلوقتي — جرّب تاني";
      return <ErrorState message={message} onRetry={() => void platformsQuery.refetch()} />;
    }

    return (
      <div ref={rootRef} className={styles.stack}>
        <section className={styles.intro} data-entrance="true">
          <p className={styles.eyebrow}>
            <span className={styles.eyebrowDot} aria-hidden="true" />
            منصاتك · خطوة الدخول
          </p>
          <h2 className={styles.headline}>
            رقم واحد وباسورد واحدة، <span className={styles.headlineMuted}>لكل المنصات.</span>
          </h2>
          <p className={styles.lede}>
            دخّل بياناتك مرة واحدة، وحدد المنصات اللي بتذاكر عليها. هنستخدم نفس البيانات على كل واحدة
            بدل ما تكتبها كل مرة.
          </p>
          <p className={styles.counter}>
            <strong>{connectedCount}</strong> من {total} منصات متصلة
          </p>
        </section>

        {unconnected.length > 0 && (
          <form className={styles.card} onSubmit={submitShared} data-entrance="true">
            <div className={styles.cardHead}>
              <span className={styles.cardTitle}>
                <KeyRound size={17} strokeWidth={1.7} aria-hidden="true" />
                بيانات مشتركة
              </span>
              <span className={styles.cardNote}>تتستخدم على كل المنصات المختارة</span>
            </div>

            <label className={styles.field}>
              <span className={styles.fieldLabel}>الرقم أو البريد</span>
              <input
                className={styles.input}
                type="text"
                inputMode="text"
                dir="auto"
                autoComplete="username"
                placeholder="01XXXXXXXXX أو name@example.com"
                value={identifier}
                onChange={(event) => setIdentifier(event.target.value)}
              />
            </label>

            <label className={styles.field}>
              <span className={styles.fieldLabel}>كلمة المرور</span>
              <span className={styles.passwordWrap}>
                <input
                  className={styles.input}
                  type={showSecret ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="كلمة مرور المنصات"
                  value={secret}
                  onChange={(event) => setSecret(event.target.value)}
                />
                <button
                  type="button"
                  className={styles.passwordToggle}
                  aria-label={showSecret ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                  aria-pressed={showSecret}
                  onClick={() => setShowSecret((v) => !v)}
                >
                  {showSecret ? <EyeOff size={17} strokeWidth={1.6} /> : <Eye size={17} strokeWidth={1.6} />}
                </button>
              </span>
            </label>

            <label className={styles.field}>
              <span className={styles.fieldLabel}>اسم البيانات (اختياري)</span>
              <input
                className={styles.input}
                type="text"
                placeholder="مثال: رقمي الأساسي"
                value={label}
                onChange={(event) => setLabel(event.target.value)}
              />
            </label>

            <div className={styles.pickerHead}>
              <span className={styles.fieldLabel}>المنصات اللي هتستخدم البيانات دي</span>
              <span className={styles.pickerCount}>{selected.length} مختارة</span>
            </div>
            <div className={styles.chips}>
              {unconnected.map((platform) => {
                const on = selected.includes(platform.key);
                return (
                  <button
                    key={platform.key}
                    type="button"
                    className={styles.chip}
                    data-on={on ? "true" : "false"}
                    aria-pressed={on}
                    onClick={() => toggleSelected(platform.key)}
                  >
                    {on ? <Check size={13} strokeWidth={2.4} aria-hidden="true" /> : null}
                    {platform.nameAr}
                  </button>
                );
              })}
            </div>

            {formError && <FieldError>{formError}</FieldError>}

            <Button
              type="submit"
              variant="primary"
              fullWidth
              loading={createMutation.isPending}
              disabled={selected.length === 0}
            >
              {selected.length === 0 ? "اختار منصة واحدة على الأقل" : `اربط ${arDigits(selected.length)} منصات بالبيانات دي`}
            </Button>
            <p className={styles.secureNote}>
              <ShieldCheck size={14} strokeWidth={1.7} aria-hidden="true" />
              كلمة المرور بتفضل على جهازك ومش بتتبعت للسيرفر خالص. السيرفر بيعرف بس إن فيه بيانات
              واسمها إيه والرقم المختصر — مش بيدخل على منصاتك ولا بيقرأها من عنده.
            </p>
          </form>
        )}

        <section className={styles.listSection} data-entrance="true">
          <p className={styles.sectionHead}>منصاتك</p>
          <div className={styles.rows}>
            {data.platforms.map((platform) => (
              <div key={platform.key} className={styles.rowWrap}>
                <div className={styles.row}>
                <PlatformMark label={platform.nameAr} />
                <span className={styles.rowText}>
                  <span className={styles.rowName}>{platform.nameAr}</span>
                  <span className={styles.rowMeta}>
                    {platform.teacherAr} · {platform.subjectAr}
                  </span>
                  {platform.connected && platform.credentialLabel ? (
                    <span className={styles.rowCred}>بيانات: {platform.credentialLabel}</span>
                  ) : null}
                  {platform.autoRead ? null : (
                    <span className={styles.rowNote}>
                      القراءة التلقائية متوقفة على المنصة دي دلوقتي، لأن حسابك عليها بيطلب كود في كل دخول.
                      افتحها من جهازك وقت ما تحتاجها.
                    </span>
                  )}
                </span>
                <span className={styles.rowActions}>
                  <StatusChip connected={platform.connected} />
                  <span className={styles.rowLinks}>
                    <button
                      type="button"
                      className={styles.quietAction}
                      onClick={() => {
                        openPlatformOnDevice(platform);
                        setReadTick((n) => n + 1);
                      }}
                    >
                      <ExternalLink size={14} strokeWidth={1.8} aria-hidden="true" />
                      افتح من جهازي
                    </button>
                    {platform.connected ? (
                      <button
                        type="button"
                        className={styles.quietAction}
                        onClick={() => disconnectMutation.mutate(platform.key)}
                        disabled={disconnectMutation.isPending}
                      >
                        <Unlink size={14} strokeWidth={1.8} aria-hidden="true" />
                        فصل
                      </button>
                    ) : (
                      <button type="button" className={styles.linkAction} onClick={() => setConnectTarget(platform)}>
                        اربط
                      </button>
                    )}
                  </span>
                </span>
                </div>
                {(() => {
                  const read = getPlatformReadState(platform.key);
                  if (!read || read.outcome === "ok") return null;
                  return (
                    <p className={styles.readNote} data-outcome={read.outcome}>
                      {read.messageAr}
                      {read.outcome === "blocked" ? (
                        <button
                          type="button"
                          className={styles.readRetry}
                          onClick={() => {
                            clearPlatformReadState(platform.key);
                            setReadTick((n) => n + 1);
                          }}
                        >
                          مسحت التنبيه، هجرّب أنا
                        </button>
                      ) : null}
                    </p>
                  );
                })()}
              </div>
            ))}
          </div>
          <p className={styles.policy}>
            مِحور مش بيدخل على منصاتك من السيرفر ولا بيحتفظ بجلسة عليها. أي فتح أو قراءة بيحصل من
            جهازك وشبكتك انت، مرة واحدة، ومن غير أي محاولة تلقائية تانية.
          </p>
        </section>

        {data.credentials.length > 0 && (
          <section className={styles.listSection} data-entrance="true">
            <p className={styles.sectionHead}>بياناتك المحفوظة</p>
            <div className={styles.rows}>
              {data.credentials.map((credential) => (
                <div key={credential.id} className={styles.credRow}>
                  <span className={styles.credTop}>
                    <span className={styles.rowText}>
                      <span className={styles.rowName}>{credential.label}</span>
                      <span className={styles.rowMeta}>{credential.identifierMasked}</span>
                    </span>
                    <span className={styles.credActions}>
                      <button type="button" className={styles.iconAction} onClick={() => setEditing(credential)} aria-label="تعديل البيانات">
                        <Pencil size={16} strokeWidth={1.7} />
                      </button>
                      <button type="button" className={styles.iconAction} onClick={() => setDeleting(credential)} aria-label="حذف البيانات">
                        <Trash2 size={16} strokeWidth={1.7} />
                      </button>
                    </span>
                  </span>
                  <span className={styles.vaultState} data-on={hasDeviceCredential(credential.id) ? "true" : "false"}>
                    {hasDeviceCredential(credential.id)
                      ? "كلمة المرور محفوظة على الجهاز ده"
                      : "كلمة المرور مش محفوظة على الجهاز ده — عدّل البيانات واكتبها تاني"}
                  </span>
                  <span className={styles.sharedWith}>
                    {credential.platformKeys.length === 0
                      ? "مش مربوطة بأي منصة"
                      : `مشتركة مع: ${credential.platformKeys
                          .map((key) => data.platforms.find((p) => p.key === key)?.nameAr ?? key)
                          .join(" · ")}`}
                  </span>
                </div>
              ))}
            </div>
          </section>
        )}

        <section className={styles.footerActions} data-entrance="true">
          <Button variant="quiet" fullWidth onClick={finish}>
            {connectedCount > 0 ? "تمام، رجعني للخطة" : "كمّل دلوقتي وأرجع لها بعدين"}
          </Button>
          {firstRun && connectedCount === 0 ? (
            <p className={styles.footerHint}>تقدر تربط منصاتك في أي وقت من «المزيد» ← «منصاتك».</p>
          ) : null}
        </section>

        <Sheet
          open={Boolean(connectTarget)}
          onOpenChange={(open) => {
            if (!open) setConnectTarget(null);
          }}
          title={connectTarget ? `اربط ${connectTarget.nameAr}` : "اربط منصة"}
          description="استخدم بيانات محفوظة، أو اكتب بيانات جديدة للمنصة دي لوحدها."
          accent="none"
        >
          <div className={styles.sheetBody}>
            {data.credentials.length > 0 && (
              <div className={styles.sheetGroup}>
                <p className={styles.fieldLabel}>بيانات محفوظة</p>
                {data.credentials.map((credential) => (
                  <button
                    key={credential.id}
                    type="button"
                    className={styles.pickRow}
                    disabled={connectMutation.isPending}
                    onClick={() => {
                      if (!connectTarget) return;
                      connectMutation.mutate({ platformKey: connectTarget.key, credentialId: credential.id });
                    }}
                  >
                    <span className={styles.rowText}>
                      <span className={styles.rowName}>{credential.label}</span>
                      <span className={styles.rowMeta}>{credential.identifierMasked}</span>
                    </span>
                    <ArrowLeft size={16} strokeWidth={1.8} aria-hidden="true" />
                  </button>
                ))}
              </div>
            )}
            <ConnectNewForm
              platformName={connectTarget?.nameAr ?? ""}
              pending={connectMutation.isPending}
              error={connectMutation.error instanceof Error ? connectMutation.error.message : null}
              onSubmit={(values) => {
                if (!connectTarget) return;
                connectMutation.mutate({ platformKey: connectTarget.key, ...values });
              }}
            />
          </div>
        </Sheet>

        <Sheet
          open={Boolean(editing)}
          onOpenChange={(open) => {
            if (!open) setEditing(null);
          }}
          title="تعديل البيانات"
          description="عدّل الاسم، أو الرقم، أو كلمة المرور. كلمة المرور مش بتظهر تاني، اكتبها بس لو عايز تغيّرها."
          accent="none"
        >
          {editing ? (
            <EditCredentialForm
              credential={editing}
              pending={updateMutation.isPending}
              error={updateMutation.error instanceof Error ? updateMutation.error.message : null}
              onSave={(patch) =>
                updateMutation.mutate({
                  id: editing.id,
                  patch: { label: patch.label, identifier: patch.identifier },
                  secret: patch.secret,
                })
              }
            />
          ) : null}
        </Sheet>

        <Sheet
          open={Boolean(deleting)}
          onOpenChange={(open) => {
            if (!open) setDeleting(null);
          }}
          title="حذف البيانات"
          description={
            deleting
              ? `هتتشال البيانات من ${arDigits(deleting.platformKeys.length)} منصة، وهترجع «مش متصل».`
              : "هتتشال البيانات المحفوظة."
          }
          accent="none"
        >
          <div className={styles.sheetActions}>
            <Button
              variant="primary"
              loading={deleteMutation.isPending}
              onClick={() => deleting && deleteMutation.mutate(deleting.id)}
            >
              احذف
            </Button>
            <Button variant="secondary" onClick={() => setDeleting(null)}>
              إلغاء
            </Button>
          </div>
        </Sheet>
      </div>
    );
  };

  return (
    <AppShell title="منصاتك" accent="none" activeRoute="/platforms" snapshot={snapshot}>
      {renderBody()}
    </AppShell>
  );
}

function ConnectNewForm({
  platformName,
  pending,
  error,
  onSubmit,
}: {
  platformName: string;
  pending: boolean;
  error: string | null;
  onSubmit: (values: { identifier: string; secret: string; label?: string }) => void;
}) {
  const [identifier, setIdentifier] = useState("");
  const [secret, setSecret] = useState("");
  const [show, setShow] = useState(false);

  return (
    <form
      className={styles.sheetGroup}
      onSubmit={(event) => {
        event.preventDefault();
        if (!identifier.trim() || secret.length < 4) return;
        onSubmit({ identifier: identifier.trim(), secret });
      }}
    >
      <p className={styles.fieldLabel}>بيانات جديدة {platformName ? `لـ${platformName}` : ""}</p>
      <label className={styles.field}>
        <span className={styles.fieldLabel}>الرقم أو البريد</span>
        <input
          className={styles.input}
          type="text"
          dir="auto"
          inputMode="text"
          value={identifier}
          onChange={(event) => setIdentifier(event.target.value)}
        />
      </label>
      <label className={styles.field}>
        <span className={styles.fieldLabel}>كلمة المرور</span>
        <span className={styles.passwordWrap}>
          <input
            className={styles.input}
            type={show ? "text" : "password"}
            value={secret}
            onChange={(event) => setSecret(event.target.value)}
          />
          <button
            type="button"
            className={styles.passwordToggle}
            aria-label={show ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
            onClick={() => setShow((v) => !v)}
          >
            {show ? <EyeOff size={17} strokeWidth={1.6} /> : <Eye size={17} strokeWidth={1.6} />}
          </button>
        </span>
      </label>
      {error ? <FieldError>{error}</FieldError> : null}
      <Button type="submit" variant="secondary" fullWidth loading={pending}>
        اربط بالبيانات دي
      </Button>
    </form>
  );
}

function EditCredentialForm({
  credential,
  pending,
  error,
  onSave,
}: {
  credential: PlatformCredentialView;
  pending: boolean;
  error: string | null;
  onSave: (patch: { label?: string; identifier?: string; secret?: string }) => void;
}) {
  const [label, setLabel] = useState(credential.label);
  const [identifier, setIdentifier] = useState("");
  const [secret, setSecret] = useState("");
  const [show, setShow] = useState(false);

  return (
    <form
      className={styles.sheetBody}
      onSubmit={(event) => {
        event.preventDefault();
        const patch: { label?: string; identifier?: string; secret?: string } = {};
        if (label.trim() && label.trim() !== credential.label) patch.label = label.trim();
        if (identifier.trim()) patch.identifier = identifier.trim();
        if (secret.length >= 4) patch.secret = secret;
        if (!patch.label && !patch.identifier && !patch.secret) return;
        onSave(patch);
      }}
    >
      <p className={styles.credHint}>الحالي: {credential.identifierMasked}</p>
      <label className={styles.field}>
        <span className={styles.fieldLabel}>اسم البيانات</span>
        <input className={styles.input} type="text" value={label} onChange={(event) => setLabel(event.target.value)} />
      </label>
      <label className={styles.field}>
        <span className={styles.fieldLabel}>رقم جديد (اختياري)</span>
        <input
          className={styles.input}
          type="text"
          dir="auto"
          placeholder="سيبه فاضي لو مش هتغيّره"
          value={identifier}
          onChange={(event) => setIdentifier(event.target.value)}
        />
      </label>
      <label className={styles.field}>
        <span className={styles.fieldLabel}>كلمة مرور جديدة (اختياري)</span>
        <span className={styles.passwordWrap}>
          <input
            className={styles.input}
            type={show ? "text" : "password"}
            placeholder="سيبتها فاضية؟ هتفضل زي ما هي"
            value={secret}
            onChange={(event) => setSecret(event.target.value)}
          />
          <button
            type="button"
            className={styles.passwordToggle}
            aria-label={show ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
            onClick={() => setShow((v) => !v)}
          >
            {show ? <EyeOff size={17} strokeWidth={1.6} /> : <Eye size={17} strokeWidth={1.6} />}
          </button>
        </span>
      </label>
      {error ? <FieldError>{error}</FieldError> : null}
      <Button type="submit" variant="primary" fullWidth loading={pending}>
        احفظ التعديل
      </Button>
    </form>
  );
}
