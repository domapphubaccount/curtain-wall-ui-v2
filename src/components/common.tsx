import { useEffect, useId, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useStore } from "../store";
import type { Epic, Member, Priority, Story, StoryType } from "../types";
import { activeTimeEntry, formatDuration, totalTrackedMs } from "../time";
import { useAuth } from "../auth";

export function Avatar({ member, title }: { member: Member | null | undefined; title?: string }) {
  if (!member) {
    return (
      <span className="avatar unassigned" title={title ?? "Unassigned"}>
        ?
      </span>
    );
  }
  const initials = member.name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("");
  return (
    <span className="avatar" style={{ background: member.color }} title={member.name}>
      {initials}
    </span>
  );
}

const TYPE_GLYPH: Record<StoryType, string> = {
  story: "S",
  bug: "B",
  task: "T",
  spike: "?",
};

export function TypeIcon({ type }: { type: StoryType }) {
  return (
    <span className={`type-icon type-${type}`} title={type}>
      {TYPE_GLYPH[type]}
    </span>
  );
}

export function PriorityIcon({ priority }: { priority: Priority }) {
  return (
    <span className={`prio prio-${priority}`} title={`${priority} priority`}>
      ⚑
    </span>
  );
}

export function StatusDot({ status }: { status: string }) {
  return <span className={`status-dot sd-${status}`} />;
}

export function EpicChip({ epic }: { epic: Epic | null | undefined }) {
  if (!epic) return null;
  return (
    <span className="chip epic" style={{ background: epic.color }}>
      {epic.name}
    </span>
  );
}

export function PointsBadge({ points }: { points: number | null }) {
  return <span className="points-badge" title="Story points">{points ?? "–"}</span>;
}

export function AttachmentBadge({ count }: { count: number }) {
  if (!count) return null;
  return (
    <span className="attachment-badge" title={`${count} attachment${count === 1 ? "" : "s"}`}>
      📎 {count}
    </span>
  );
}

/** Start/stop control for a task's timer — available to the real assignee and administrators. */
export function TimerControl({ story }: { story: Story }) {
  const { project, dispatch } = useStore();
  const { user } = useAuth();
  const [, setTick] = useState(0);
  const running = activeTimeEntry(story);

  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setTick((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [running?.id]);

  if (!story.assigneeId) return null;

  const assignee = project.members.find((member) => member.id === story.assigneeId);
  const canTrack = user?.role === "ADMIN" || assignee?.userId === user?.id;
  const totalMs = totalTrackedMs(story);

  return (
    <span className="timer-control">
      <button
        className={`timer-btn${running ? " running" : ""}`}
        disabled={!canTrack}
        title={canTrack ? (running ? "Stop timer" : "Start timer") : "Only the assignee or an administrator can use this timer"}
        onClick={(e) => {
          e.stopPropagation();
          if (running) dispatch({ type: "story/timerStop", id: story.id });
          else if (canTrack) dispatch({ type: "story/timerStart", id: story.id });
        }}
      >
        {running ? "⏹" : "▶"}
      </button>
      {(running || totalMs > 0) && (
        <span className={`timer-elapsed${running ? " running" : ""}`}>{formatDuration(totalMs)}</span>
      )}
    </span>
  );
}

export function Modal({
  title,
  onClose,
  children,
  narrow,
  elevated,
  describedBy,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  narrow?: boolean;
  elevated?: boolean;
  describedBy?: string;
}) {
  const titleId = useId();
  return (
    <div
      className={`modal-overlay${elevated ? " elevated" : ""}`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`modal${narrow ? " narrow" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={describedBy}
      >
        <h2 id={titleId}>{title}</h2>
        {children}
      </div>
    </div>
  );
}

export type PendingConfirm =
  | {
      title: string;
      message: string;
      mode: "confirm";
      tone?: "danger" | "default";
      confirmLabel?: string;
      cancelLabel?: string;
      onConfirm: () => void;
    }
  | {
      title: string;
      message: string;
      mode: "notice";
      tone?: "danger" | "default";
      confirmLabel?: string;
    };

export function skippedFilesMessage(names: readonly string[]): string {
  const listed = names.map((name) => `"${name}"`).join(", ");
  const many = names.length !== 1;
  return `${listed} ${many ? "are" : "is"} over the 5MB limit and ${many ? "were" : "was"} skipped.`;
}

export function ConfirmDialog(props: PendingConfirm & { onClose: () => void }) {
  const { title, message, mode, tone = "default", confirmLabel, onClose } = props;
  const cancelLabel = props.mode === "confirm" ? (props.cancelLabel ?? "Cancel") : "Cancel";
  const messageId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<Element | null>(null);
  const confirmedRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const isDangerConfirm = mode === "confirm" && tone === "danger";
  const resolvedConfirmLabel = confirmLabel ?? (mode === "notice" ? "OK" : "Confirm");

  useEffect(() => {
    triggerRef.current = document.activeElement;
    const initial = isDangerConfirm ? cancelRef.current : confirmRef.current;
    initial?.focus();
    return () => {
      const trigger = triggerRef.current;
      if (trigger instanceof HTMLElement && document.contains(trigger)) {
        trigger.focus();
      }
    };
  }, [isDangerConfirm]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        onCloseRef.current();
        return;
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        e.stopPropagation();
        e.stopImmediatePropagation();
        return;
      }
      if (e.key !== "Tab") return;
      const buttons = [cancelRef.current, confirmRef.current].filter(
        (button): button is HTMLButtonElement => button != null
      );
      if (buttons.length === 0) return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      if (buttons.length === 1) {
        buttons[0].focus();
        return;
      }
      const currentIndex = buttons.findIndex((button) => button === document.activeElement);
      const nextIndex = e.shiftKey
        ? (currentIndex <= 0 ? buttons.length - 1 : currentIndex - 1)
        : (currentIndex === buttons.length - 1 || currentIndex < 0 ? 0 : currentIndex + 1);
      buttons[nextIndex].focus();
    }
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, []);

  function handleConfirm() {
    if (props.mode !== "confirm" || confirmedRef.current) return;
    confirmedRef.current = true;
    props.onConfirm();
    onClose();
  }

  return (
    <Modal title={title} onClose={onClose} narrow elevated describedBy={messageId}>
      <p id={messageId} className="confirm-message">{message}</p>
      <div className="modal-actions">
        {mode === "confirm" && (
          <button ref={cancelRef} className="btn" onClick={onClose}>
            {cancelLabel}
          </button>
        )}
        <button
          ref={confirmRef}
          className={isDangerConfirm ? "btn btn-danger-solid" : "btn btn-primary"}
          onClick={mode === "notice" ? onClose : handleConfirm}
        >
          {resolvedConfirmLabel}
        </button>
      </div>
    </Modal>
  );
}

export function formatDate(ymd: string): string {
  const d = new Date(ymd + "T00:00:00");
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function daysLeft(endDate: string): number {
  const end = new Date(endDate + "T23:59:59").getTime();
  return Math.max(0, Math.ceil((end - Date.now()) / (24 * 60 * 60 * 1000)));
}
