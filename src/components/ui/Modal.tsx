"use client";

import { useEffect, useId, useRef } from "react";
import { Button } from "./Button";
import { Icon } from "./Icon";

type ModalProps = {
  open: boolean;
  title: string;
  children: React.ReactNode;
  onClose: () => void;
};

export function Modal({ open, title, children, onClose }: ModalProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }
    if (open && !dialog.open) {
      dialog.showModal();
    }
    if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-md border border-line bg-surface p-5 text-ink shadow-md backdrop:bg-ink/40 backdrop:backdrop-blur-[2px] open:animate-enter"
      onClose={onClose}
      onCancel={onClose}
    >
      <div className="mb-2 flex items-start justify-between gap-3">
        <h2 id={titleId} className="text-lg font-semibold tracking-tight">
          {title}
        </h2>
        <Button variant="ghost" size="sm" onClick={onClose} aria-label="Close dialog" className="-mr-1.5 -mt-1 size-8 px-0">
          <Icon name="close" />
        </Button>
      </div>
      {children}
    </dialog>
  );
}
