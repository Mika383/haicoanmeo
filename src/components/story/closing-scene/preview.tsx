"use client";

import { useEffect, useRef, useState } from "react";
import { TimelineMemoryCard } from "../timeline-memory-card";
import { asset, heading, sampleMemories, type closingOptions } from "./fixtures";
import { mountClosing } from "./scroll";

const formatter = new Intl.DateTimeFormat("vi-VN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const icon = "/brand/logo-icon.webp";

export function ClosingPreview({ initialOptions }: { initialOptions: ReturnType<typeof closingOptions> }) {
  const root = useRef<HTMLElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const [options, setOptions] = useState(initialOptions);
  const [page, setPage] = useState(0);
  const [detail, setDetail] = useState<ReturnType<typeof sampleMemories>[number]>();
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(initialOptions.error);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const memoryItems = sampleMemories(options.count, options.stress);
  const limit = options.count === 6 ? 6 : 12;
  const items = options.count === 6 && page ? sampleMemories(12, false).slice(6) : memoryItems.slice(0, limit);

  useEffect(() => () => clearTimeout(timer.current), []);

  useEffect(() => {
    if (!root.current) return;
    return mountClosing(root.current, options.poster);
  }, [options.poster, page, options.count]);

  function changePage(next: number) {
    setLoading(true);
    timer.current = setTimeout(() => {
      setPage(next);
      setFailed(false);
      setLoading(false);
    }, 280);
  }

  function openMemory(id: string, _title: string, button: HTMLButtonElement) {
    opener.current = button;
    setDetail(items.find((entry) => entry.id === id));
    dialog.current?.showModal();
  }

  return (
    <main className="closing-preview" ref={root} data-theme={options.dark ? "dark" : "light"}
      data-motion="" data-start="" lang="vi" id="welcome">
      <section className="book" id="timeline" aria-labelledby="timeline-title">
        <div className="book-stage">
          <div className="closing-world" aria-hidden="true">
            <picture className="closing-origin">
              <source media="(max-width: 375px) and (orientation: portrait)" srcSet={asset(options.dark ? "open-dark-compact" : "open-compact")} />
              <source media="(max-aspect-ratio: 3/5)" srcSet={asset(options.dark ? "open-dark-portrait" : "open-portrait")} />
              <img src={asset(options.dark ? "open-dark-wide" : "open-wide")} alt="" fetchPriority="high" />
            </picture>
            <picture className="closing-room-poster">
              <source media="(max-aspect-ratio: 3/5)" srcSet={asset("room-portrait")} />
              <img src={asset("room-wide")} alt="" />
            </picture>
            <picture className="closing-window-poster">
              <source media="(max-aspect-ratio: 3/5)" srcSet={asset("window-portrait")} />
              <img src={asset("window-wide")} alt="" />
            </picture>
            <picture className="closing-landscape">
              <source media="(max-aspect-ratio: 3/5)" srcSet={asset(options.dark ? "blue-portrait" : "dawn-portrait")} />
              <img src={asset(options.dark ? "blue-wide" : "dawn-wide")} alt="" />
            </picture>
          </div>
          <div className="closing-canvas" aria-hidden="true" />
          <div className="closing-fold-shadow" aria-hidden="true" />
          <div className="book-paper">
            <div className="album-page-surface closing-sheet" aria-hidden="true" />
            <div className="timeline-page">
              <div className="timeline-heading content-width">
                <p className="eyebrow">Album kỷ niệm</p>
                <h2 id="timeline-title" tabIndex={-1}>{heading("timeline")} <em>{heading("timelineAccent")}</em></h2>
                <p className="timeline-hint" data-scroll-hint>Vuốt ngang hoặc dùng mũi tên để xem ảnh</p>
                {!items.length && <p className="memory-empty">Chưa có kỷ niệm được chia sẻ.</p>}
              </div>
              <div className="timeline-viewport" aria-label="Kỷ niệm">
                <div className="timeline-track">
                  <canvas className="ribbon" aria-hidden="true" hidden={!items.length} />
                  <ol data-memories>
                    {items.map((entry, index) => (
                      <TimelineMemoryCard key={entry.id} id={entry.id} index={index}
                        title={entry.title} date={entry.date} summary={entry.summary}
                        coverUrl={entry.url} coverAlt={entry.alt} formatter={formatter}
                        owner editing={options.editing}
                        draftLabel={options.editing && index === 0 ? "Bản nháp" : undefined}
                        onOpen={openMemory} />
                    ))}
                  </ol>
                </div>
              </div>
              <div className="timeline-controls content-width">
                <div className="progress-group">
                  <span data-current>{items.length ? "01" : "00"}</span>
                  <div className="timeline-progress" aria-hidden="true"><span /></div>
                  <span>{String(items.length).padStart(2, "0")}</span>
                </div>
                <div className="timeline-buttons">
                  <button type="button" className="arrow-button" data-previous aria-label="Kỷ niệm trước" disabled>←</button>
                  <button type="button" className="arrow-button" data-next aria-label="Kỷ niệm sau" disabled={items.length < 2}>→</button>
                  <a className="button turn-button" href="#ending" data-turn>Lật trang <span aria-hidden="true">↗</span></a>
                </div>
                <div className="story-pagination">
                  {page > 0 && <button className="button" disabled={loading} onClick={() => changePage(0)}>Trang trước</button>}
                  {options.count === 6 && !page && !failed && (
                    <button className="button" disabled={loading} onClick={() => changePage(1)}>
                      {loading ? "Đang tải…" : "Tải thêm kỷ niệm"}
                    </button>
                  )}
                  {failed && <>
                    <span role="alert">Chưa tải được kỷ niệm.</span>
                    <button className="button" disabled={loading} onClick={() => changePage(0)}>{loading ? "Đang tải…" : "Thử lại"}</button>
                  </>}
                </div>
              </div>
            </div>
          </div>
          <section className="ending chapter closing-sheet" id="ending" aria-labelledby="ending-title" data-photo={options.endingPhoto}>
            {options.endingPhoto && (
              <figure className="ending-print">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="ending-photo" src={asset("memory-1")} alt="Sương sớm giữa những tầng rừng thông" width="900" height="640" />
              </figure>
            )}
            <div className="ending-copy" tabIndex={-1}>
              <h2 id="ending-title">{heading("ending")}<br /> <em>{heading("endingAccent")}</em></h2>
              <p>{heading("endingNote")}</p>
              <p>Hân Thư <span aria-hidden="true">♡</span> Hải</p>
            </div>
          </section>
          <section className="thanks chapter" id="thanks" aria-labelledby="thanks-title">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={icon} width={96} height={80} alt="" />
            <h2 id="thanks-title">{heading("thanks")}<br /> <em>{heading("thanksAccent")}</em></h2>
            <p>{heading("thanksNote")}</p>
            <a className="button" href="#welcome">Về đầu trang <span aria-hidden="true">↑</span></a>
          </section>
          <a className="closing-start button" href="#timeline-title" data-read>Cuộn để xem album <span aria-hidden="true">↓</span></a>
        </div>
      </section>
      <button type="button" className="closing-theme" aria-label="Chế độ tối" aria-pressed={options.dark}
        onClick={() => setOptions((value) => ({ ...value, dark: !value.dark }))}>
        <span aria-hidden="true">{options.dark ? "☼" : "☾"}</span><span>{options.dark ? "Sáng" : "Tối"}</span>
      </button>
      <dialog ref={dialog} className="closing-detail" aria-labelledby="closing-detail-title"
        onClose={() => opener.current?.focus({ preventScroll: true })}>
        {detail && <>
          <form method="dialog"><button className="arrow-button" aria-label="Đóng kỷ niệm" autoFocus>×</button></form>
          <p><time dateTime={detail.date}>{formatter.format(new Date(detail.date))}</time></p>
          <h2 id="closing-detail-title">{detail.title}</h2>
          {detail.url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={detail.url} alt={detail.alt} />
          )}
          <p>{detail.summary}</p>
        </>}
      </dialog>
    </main>
  );
}
