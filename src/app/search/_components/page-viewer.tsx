"use client";

import Image from "next/image";
import { useState } from "react";
import { fr } from "@codegouvfr/react-dsfr";
import { printImage } from "./print-image";

// Les crans du zoom, en pourcentage : 100 % montre la page entière dans la
// hauteur de la visionneuse.
const ZOOM_STEPS = [50, 75, 100, 150, 200, 300] as const;
const INITIAL_STEP = ZOOM_STEPS.indexOf(100);

// La visionneuse, sombre dans les deux thèmes comme sa maquette : hors du
// DSFR, elle n'en suit pas les couleurs.
const TOOL =
  "flex size-6 shrink-0 items-center justify-center text-white disabled:opacity-40";

function ToolLabel({ children }: { children: string }) {
  return <span className={fr.cx("fr-sr-only")}>{children}</span>;
}

function ZoomControls({
  step,
  onStep,
}: {
  step: number;
  onStep: (step: number) => void;
}) {
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        disabled={step === 0}
        onClick={() => onStep(step - 1)}
        className={`${fr.cx("fr-icon-subtract-line")} ${TOOL}`}
      >
        <ToolLabel>Dézoomer</ToolLabel>
      </button>
      <output
        aria-live="polite"
        className="flex h-6 w-[51px] items-center justify-center bg-[#161616] text-xs font-medium text-white"
      >
        <ToolLabel>Zoom : </ToolLabel>
        {ZOOM_STEPS[step]} %
      </output>
      <button
        type="button"
        disabled={step === ZOOM_STEPS.length - 1}
        onClick={() => onStep(step + 1)}
        className={`${fr.cx("fr-icon-add-line")} ${TOOL}`}
      >
        <ToolLabel>Zoomer</ToolLabel>
      </button>
    </div>
  );
}

function FileTools({ src, title }: { src: string; title: string }) {
  return (
    <div className="flex items-center gap-3">
      <a
        href={src}
        download={title}
        className={`${fr.cx("fr-icon-download-line")} ${TOOL} bg-none`}
      >
        <ToolLabel>Télécharger la page originale</ToolLabel>
      </a>
      <button
        type="button"
        onClick={() => printImage(src, title)}
        className={`${fr.cx("fr-icon-printer-line")} ${TOOL}`}
      >
        <ToolLabel>Imprimer la page originale</ToolLabel>
      </button>
    </div>
  );
}

// La page numérisée en grand, avec son zoom, son téléchargement et son
// impression. `title` nomme le fichier téléchargé et la page imprimée.
export function PageViewer({
  src,
  number,
  width,
  height,
  title,
}: {
  src: string;
  number: number;
  width: number;
  height: number;
  title: string;
}) {
  const [step, setStep] = useState(INITIAL_STEP);
  return (
    <div className="flex min-w-0 flex-col bg-[#1e1e1e] md:min-h-0 md:flex-1">
      <div className="flex h-14 shrink-0 items-center justify-between gap-4 bg-[#242424] px-4 md:px-8">
        <p className="fr-text--sm fr-mb-0 font-bold text-white">
          Page originale
        </p>
        <div className="flex items-center gap-4">
          <ZoomControls step={step} onStep={setStep} />
          <span aria-hidden="true" className="-mr-px h-6 w-px bg-[#353535]" />
          <FileTools src={src} title={title} />
        </div>
      </div>
      {/* La hauteur de la zone, sans barres de défilement, sert de
          référence au zoom : 100 % montre la page entière. `tabIndex` :
          voir la transcription (`original-page-dialog.tsx`). */}
      <div className="relative h-[30rem] [--viewer-padding:1rem] [container-type:size] md:h-auto md:min-h-0 md:flex-1 md:[--viewer-padding:2rem]">
        <div
          role="region"
          aria-label="Page originale"
          tabIndex={0}
          className="absolute inset-0 flex overflow-auto p-[var(--viewer-padding)]"
        >
          <Image
            src={src}
            alt={`Image numérisée de la page ${number}`}
            width={width}
            height={height}
            unoptimized
            style={{
              height: `calc((100cqh - 2 * var(--viewer-padding)) * ${ZOOM_STEPS[step] / 100})`,
            }}
            className="m-auto block w-auto max-w-none border border-[#353535] bg-white"
          />
        </div>
      </div>
    </div>
  );
}
