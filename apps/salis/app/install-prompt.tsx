"use client";

import { usePathname } from "next/navigation";
import { useState } from "react";
import { useInstallPrompt, type InstallMode } from "@crivelo/pwa/install";
import { Button } from "@crivelo/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@crivelo/ui/sheet";
import { Icon } from "./icons";
import { salisPwa } from "./pwa.config";
import { SalisMark } from "./salis-mark";

/**
 * "Instale o Salis" — copy and placement only; the install state (platform,
 * the captured `beforeinstallprompt`, standalone, the dismissed flag) is
 * `@crivelo/pwa/install`.
 *
 * {@link InstallInvite} is mounted in `AppShell`, not on the Receitas page, for
 * a reason: the package registers its `beforeinstallprompt` listener when the
 * module is first evaluated, and the event can fire while the student is still
 * on `/onboarding`. The shell loads on every route, so the listener is live from
 * first paint and the invite can open the moment they land on `/receitas`.
 */

const BODY = "Abra direto da tela inicial e use sem internet.";

function InstallSheet({
  mode,
  open,
  onOpenChange,
  onInstall,
}: {
  mode: InstallMode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onInstall: () => void;
}) {
  const ios = mode === "ios";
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
        {ios ? (
          <div className="flex flex-col gap-5 px-4">
            <ol className="flex flex-col gap-3 text-body text-fg">
              <li className="flex items-start gap-3">
                <Step n={1} />
                <span className="text-pretty">
                  Toque em Compartilhar{" "}
                  <span className="inline-block align-[-3px] text-brand">
                    <Icon name="share" size={18} />
                  </span>
                  . Se não o encontrar, abra antes o menu ···.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <Step n={2} />
                <span className="text-pretty">
                  Escolha Adicionar à Tela de Início.
                </span>
              </li>
            </ol>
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

/** Onboarding's numbered badge, at list size. */
function Step({ n }: { n: number }) {
  return (
    <span
      aria-hidden="true"
      className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-soft font-mono text-data-sm font-medium text-brand-soft-ink"
    >
      {n}
    </span>
  );
}

/** The once-only invite on Receitas. Any close — button, overlay, Esc — dismisses it for good. */
export function InstallInvite() {
  const pathname = usePathname();
  const { mode, autoPrompt, install, dismiss } = useInstallPrompt(salisPwa);
  return (
    <InstallSheet
      mode={mode}
      open={autoPrompt && pathname === "/receitas"}
      onOpenChange={(open) => {
        if (!open) dismiss();
      }}
      onInstall={() => void install()}
    />
  );
}

/**
 * Aprender's permanent "Instalar o app". Renders nothing when installed, when
 * the browser offers no install path, and on the server (the hook's server
 * snapshot is `"none"`), so the HTML never carries a dead button.
 */
export function InstallControl() {
  const { mode, install } = useInstallPrompt(salisPwa);
  const [open, setOpen] = useState(false);
  if (mode !== "prompt" && mode !== "ios") return null;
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
      {mode === "ios" && (
        <InstallSheet
          mode={mode}
          open={open}
          onOpenChange={setOpen}
          onInstall={() => setOpen(false)}
        />
      )}
    </section>
  );
}
