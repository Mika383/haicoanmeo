"use client";

import { memo, useRef } from "react";
import { calendarDate } from "@/lib/story/fields";
import { AlbumPhotoPreview } from "./album-image";
import { Photo } from "./chapters";

export const TimelineMemoryCard = memo(function TimelineMemoryCard({
  id, index, title, date, summary, coverUrl, coverAlt, preview, draftLabel, formatter, owner, editing, onOpen, album = false,
}: {
  id: string;
  index: number;
  title: string;
  date: string;
  summary: string;
  coverUrl?: string;
  coverAlt?: string;
  preview?: string;
  draftLabel?: string;
  formatter: Intl.DateTimeFormat;
  owner: boolean;
  editing: boolean;
  album?: boolean;
  onOpen: (id: string, title: string, button: HTMLButtonElement) => void;
}) {
  const pointer = useRef({ x: 0, y: 0, moved: false });
  const image = <Photo phase="background" photo={coverUrl ? { id, url: coverUrl, alt: coverAlt ?? "" } : null}
    width={360} height={255} />;
  return (
    <li id={album ? `memory-${id}` : undefined} className={album ? "album-leaf" : undefined}
      data-album-leaf={album ? id : undefined} data-memory-layout={album ? index % 4 : undefined}>
      <button type="button" className="memory-card"
        data-memory={index} data-edit-memory={owner ? id : undefined} data-memory-editable={editing ? "" : undefined}
        aria-haspopup="dialog"
        onPointerDown={editing ? (event) => {
          pointer.current = { x: event.clientX, y: event.clientY, moved: false };
        } : undefined}
        onPointerMove={editing ? (event) => {
          const start = pointer.current;
          if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8) start.moved = true;
        } : undefined}
        onPointerCancel={editing ? () => { pointer.current.moved = true; } : undefined}
        onClick={(event) => {
          if (album && event.detail) {
            const selection = document.getSelection();
            if (selection && !selection.isCollapsed && event.currentTarget.contains(selection.anchorNode)) return;
          }
          if (!editing || !event.detail || !pointer.current.moved) onOpen(id, title, event.currentTarget);
        }}
      >
        {owner || album ? <span data-memory-image data-print-photo={album ? "" : undefined}>{image}{preview && <AlbumPhotoPreview src={preview} />}</span> : image}
        {editing && <span data-memory-pencil aria-hidden="true">✎</span>}
        <span className="memory-card-body">
          {draftLabel && <span data-memory-draft>{draftLabel}</span>}
          <time dateTime={date}>{formatter.format(calendarDate(date))}</time>
          <span className="memory-card-title">{title}</span>
          <span className="memory-card-summary">{summary}</span>
        </span>
        {album && !coverUrl && !preview && <span className="memory-pressed-flower" aria-hidden="true" />}
      </button>
    </li>
  );
});
