"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useInstallPrompt } from "@crivelo/pwa/install";
import { Button } from "@crivelo/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@crivelo/ui/sheet";
import { useDeviceStore } from "./device-store";
import { Icon } from "./icons";
import { salisPwa } from "./pwa.config";
import { SalisMark } from "./salis-mark";

/**
 * "Instale o Salis" — copy and placement only; the install state (platform,
 * the captured `beforeinstallprompt`, standalone, the dismissed flag) is
 * `@crivelo/pwa/install`.
 *
 * {@link InstallInvite} is mounted in `AppShell`, not on the Receitas page: the
 * package registers its `beforeinstallprompt` listener when the module is first
 * evaluated, and the event can fire while the student is still on
 * `/onboarding`. The shell loads on every route, so the listener is live from
 * first paint.
 */

const BODY = "Abra direto da tela inicial e use sem internet.";

/** What the sheet asks of the student: one tap, or steps to follow. */
type Variant = "prompt" | "ios" | "manual";

const STEPS: Record<"ios" | "manual", ReactNode[]> = {
  ios: [
    <>
      Toque em Compartilhar{" "}
      <span className="inline-block align-[-3px] text-brand">
        <Icon name="share" size={18} />
      </span>
      . Se não o encontrar, abra antes o menu ···.
    </>,
    "Escolha Adicionar à Tela de Início.",
  ],
  manual: ["Abra o menu ⋮ do navegador e toque em Instalar app."],
};

function InstallSheet({
  variant,
  open,
  onOpenChange,
  onInstall,
}: {
  variant: Variant;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onInstall: () => void;
}) {
  const steps = variant === "prompt" ? null : STEPS[variant];
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom"
        closeLabel="Fechar"
        className="mx-auto max-w-content gap-0 rounded-t-sheet bg-surface pb-8"
      >
        <SheetHeader className="gap-1 px-4 pt-6 pb-4">
          <SalisMark px={32} className="mb-2 text-mark-ink" />
          <SheetTitle className="text-h3 text-fg">Instale o Salis</SheetTitle>
          <SheetDescription className="text-pretty text-body-sm text-fg-2">
            {BODY}
          </SheetDescription>
        </SheetHeader>
        {steps ? (
          <div className="flex flex-col gap-5 px-4">
            {steps.length > 1 ? (
              <ol className="flex flex-col gap-3 text-body text-fg">
                {steps.map((step, i) => (
                  <li key={i} className="flex items-start gap-3">
                    <span
                      aria-hidden="true"
                      className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-soft font-mono text-data-sm font-medium text-brand-soft-ink"
                    >
                      {i + 1}
                    </span>
                    <span className="text-pretty">{step}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-pretty text-body text-fg">{steps[0]}</p>
            )}
            <Button
              onClick={() => onOpenChange(false)}
              className="h-13 w-full text-body"
            >
              Entendi
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-3 px-4">
            <Button onClick={onInstall} className="h-13 w-full text-body">
              Instalar
            </Button>
            <Button
              variant="secondary"
              onClick={() => onOpenChange(false)}
              className="h-13 w-full text-body"
            >
              Agora não
            </Button>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}

/** How long after landing on Receitas the invite may still open. */
const LANDING_WINDOW_MS = 3000;

/**
 * The once-only invite on Receitas, for an onboarded student.
 *
 * It opens only if it becomes eligible within {@link LANDING_WINDOW_MS} of
 * landing on `/receitas` — a `beforeinstallprompt` that arrives later must not
 * slide a sheet over a student mid-tap; Aprender's control covers them. Once
 * shown, ANY close (button, overlay, Esc, install, navigating away) dismisses it
 * for good.
 */
export function InstallInvite() {
  const pathname = usePathname();
  const { state, loaded } = useDeviceStore();
  const { mode, autoPrompt, install, dismiss } = useInstallPrompt(salisPwa);
  const onReceitas = pathname === "/receitas";
  const eligible = autoPrompt && loaded && state.onboarding_done && onReceitas;

  const [landing, setLanding] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!onReceitas) return;
    setLanding(true);
    const timer = setTimeout(() => setLanding(false), LANDING_WINDOW_MS);
    return () => {
      clearTimeout(timer);
      setLanding(false);
      setOpen(false); // leaving Receitas closes (and so dismisses) the invite
    };
  }, [onReceitas]);

  useEffect(() => {
    if (landing && eligible) setOpen(true);
  }, [landing, eligible]);

  // Shown, then closed for any reason → never again.
  useEffect(() => {
    if (open) return dismiss;
  }, [open, dismiss]);

  return (
    <InstallSheet
      // Frozen to the two auto-invite variants, so the mode turning "manual"
      // or "installed" after Instalar never swaps the copy mid slide-out.
      variant={mode === "ios" ? "ios" : "prompt"}
      open={open}
      onOpenChange={setOpen}
      onInstall={() => {
        setOpen(false);
        void install();
      }}
    />
  );
}

/**
 * Aprender's permanent "Instalar o app". Renders nothing when installed, when
 * the browser offers no install path, and on the server (the hook's server
 * snapshot is `"none"`), so the HTML never carries a dead button. After a
 * cancelled native dialog (`"manual"`) it stays, pointing at the browser menu.
 */
export function InstallControl() {
  const { mode, install } = useInstallPrompt(salisPwa);
  const [open, setOpen] = useState(false);
  if (mode !== "prompt" && mode !== "ios" && mode !== "manual") return null;
  return (
    <section aria-labelledby="aplicativo" className="flex flex-col gap-3">
      <h2 id="aplicativo" className="text-h3 font-semibold text-fg">
        Aplicativo
      </h2>
      <p className="text-pretty text-body-sm text-fg-2">{BODY}</p>
      <Button
        variant="outline"
        onClick={() => (mode === "prompt" ? void install() : setOpen(true))}
        className="h-13 w-full border-border-strong bg-surface text-body text-fg hover:bg-surface-sunken hover:text-fg"
      >
        Instalar o app
      </Button>
      {mode !== "prompt" && (
        <InstallSheet
          variant={mode}
          open={open}
          onOpenChange={setOpen}
          onInstall={() => setOpen(false)}
        />
      )}
    </section>
  );
}
