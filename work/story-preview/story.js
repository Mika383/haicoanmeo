const memories = [
  {
    date: '2025-02-14', title: 'Buổi hẹn đầu', summary: 'Hai tách cà phê và một buổi chiều trôi thật chậm.',
    story: 'Tụi mình gọi hai ly cà phê rồi cứ ngồi nói hết chuyện này đến chuyện khác. Đến khi quán bật đèn, cả hai mới nhận ra đã quên nhìn giờ.',
    photos: [['coffee', 'Hai tách cà phê cạnh cửa sổ'], ['flowers', 'Những bông hoa trong một buổi chiều']],
  },
  {
    date: '2025-04-30', title: 'Đi trốn lên đồi', summary: 'Một chuyến đi mà cả hai thức dậy trước bình minh.',
    story: 'Buổi sáng hôm ấy trời se lạnh. Tụi mình đứng cạnh nhau chờ nắng lên trên những ngọn đồi. Đến lúc xuống núi, máy ảnh đã đầy những tấm chụp gần như cùng một góc.',
    photos: [['hills', 'Đồi xanh nhìn từ trên cao vào lúc bình minh']],
  },
  {
    date: '2025-08-23', title: 'Đường về có nắng', summary: 'Tụi mình đi bộ thêm một vòng để ngắm nắng cuối ngày.',
    story: 'Con đường qua đồng cỏ dài hơn tụi mình nghĩ. Hôm đó chẳng ai vội về. Cả hai chỉ đi thật chậm và đợi ánh nắng cuối ngày rơi xuống phía sau đồi.',
    photos: [['couple', 'Hai người nắm tay đi qua đồng cỏ lúc hoàng hôn'], ['hills', 'Ánh nắng chiếu qua những sườn đồi']],
  },
  {
    date: '2025-11-15', title: 'Một bó hoa nhỏ', summary: 'Một món quà mang về giữa tuần, chẳng nhân dịp gì cả.',
    story: 'Tụi mình cắm hoa vào chiếc ly còn dư trên bàn. Mỗi lần đi ngang lại ngắm một chút. Thế là một ngày giữa tuần có thêm một tấm ảnh để nhớ.',
    photos: [['flowers', 'Hoa trong bộ ảnh minh họa']],
  },
  {
    date: '2026-02-14', title: 'Hoàng hôn bên nhau', summary: 'Khép lại một năm đầu tiên bên bờ biển.',
    story: 'Tụi mình ra biển vừa kịp lúc trời đổi màu. Hai đứa cùng nhìn mặt nước một lúc lâu. Lúc về, trong túi vẫn còn vài hạt cát.',
    photos: [['sunset', 'Bờ biển vào lúc mặt trời lặn'], ['couple', 'Hai người đi cùng nhau trong nắng chiều']],
  },
];

const book = document.querySelector('.book');
const stage = book.querySelector('.book-stage');
const paper = book.querySelector('.book-paper');
const timelinePage = paper.querySelector('.timeline-page');
const ending = book.querySelector('.ending');
const viewport = book.querySelector('.timeline-viewport');
const track = book.querySelector('.timeline-track');
const ribbon = track.querySelector('canvas');
const memoryList = track.querySelector('[data-memories]');
const previousButton = book.querySelector('[data-previous]');
const nextButton = book.querySelector('[data-next]');
const turnLink = book.querySelector('[data-turn]');
const currentLabel = book.querySelector('[data-current]');
const progress = book.querySelector('.timeline-progress');
const hint = book.querySelector('[data-scroll-hint]');
const memoryDialog = document.querySelector('.memory-dialog');
const photoDialog = document.querySelector('.photo-dialog');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const pad = (value) => String(value).padStart(2, '0');
const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
const displayDate = (date) => date.split('-').reverse().join('/');
const photoPath = (name) => `media/${name}.webp`;

let lenis;
let bookTrigger;
let desktopTimeline = false;
let bookTravel;
let letterScene;
let clockScene;
let activeIndex = 0;
let activeMemory;
let galleryIndex = 0;
let dialogOpener;

document.querySelector('[data-total]').textContent = pad(memories.length);
memoryList.innerHTML = memories.map((memory, index) => `
  <li><button type="button" class="memory-card" aria-haspopup="dialog" data-memory="${index}">
    <img src="${photoPath(memory.photos[0][0])}" alt="" width="360" height="255" loading="lazy">
    <span class="memory-card-body">
      <time datetime="${memory.date}">${displayDate(memory.date)}</time>
      <span class="memory-card-title">${memory.title}</span>
      <span class="memory-card-summary">${memory.summary}</span>
    </span>
  </button></li>`).join('');

function drawRibbon() {
  const width = track.offsetWidth;
  const height = ribbon.clientHeight;
  if (!width || !height) return;
  const scale = Math.min(devicePixelRatio || 1, 2);
  ribbon.width = Math.round(width * scale);
  ribbon.height = Math.round(height * scale);
  const context = ribbon.getContext('2d');
  context.scale(scale, scale);
  const points = [...memoryList.children].map((card) => [card.offsetLeft + card.offsetWidth / 2, card.offsetTop + 40]);
  const knots = [[-18, 106], ...points, [width + 20, 120]];
  const color = getComputedStyle(document.documentElement).getPropertyValue('--ribbon').trim();

  function trace(offset) {
    context.beginPath();
    context.moveTo(knots[0][0], knots[0][1] + offset);
    for (let index = 1; index < knots.length; index += 1) {
      const [x1, y1] = knots[index - 1];
      const [x2, y2] = knots[index];
      const span = x2 - x1;
      context.bezierCurveTo(x1 + span * .52, y1 + 118 + offset, x2 - span * .48, y2 + 111 + offset, x2, y2 + offset);
    }
  }

  trace(2);
  context.lineWidth = 10;
  context.strokeStyle = 'oklch(42% .08 355 / .16)';
  context.stroke();
  trace(0);
  context.lineWidth = 8;
  context.strokeStyle = color;
  context.stroke();
  trace(-2);
  context.lineWidth = 1;
  context.strokeStyle = 'oklch(97% .035 17 / .78)';
  context.stroke();
}

const ribbonObserver = new ResizeObserver(drawRibbon);
ribbonObserver.observe(track);
document.fonts?.ready.then(drawRibbon);

const horizontalDistance = () => Math.max(0, track.offsetWidth - viewport.clientWidth);

function measureBook() {
  const intro = Math.max(1500, stage.clientHeight * 2.18);
  const slide = desktopTimeline ? Math.max(720, horizontalDistance() * 1.12) : 0;
  const turnStart = intro + slide + (desktopTimeline ? 215 : 155);
  const turnLength = Math.max(860, stage.clientHeight * 1.15);
  return { intro, slide, turnStart, turnLength, total: turnStart + turnLength + 100 };
}

function showProgress(value) {
  const fraction = clamp(value, 0, 1);
  activeIndex = Math.round(fraction * (memories.length - 1));
  const label = pad(activeIndex + 1);
  if (currentLabel.textContent !== label || !progress.style.getPropertyValue('--progress')) {
    currentLabel.textContent = label;
    progress.style.setProperty('--progress', (activeIndex + 1) / memories.length);
    previousButton.disabled = activeIndex === 0;
    nextButton.disabled = activeIndex === memories.length - 1;
  }
  turnLink.hidden = fraction < .985 && horizontalDistance() > 2;
}

function goToY(y, immediate = false, duration = .82) {
  if (lenis) lenis.scrollTo(y, { immediate, duration });
  else window.scrollTo({ top: y, behavior: immediate || reducedMotion.matches ? 'instant' : 'smooth' });
}

function getChapterPosition(section) {
  if (section === ending && bookTrigger) return bookTrigger.start + bookTravel.turnStart + bookTravel.turnLength * .65;
  if (section === book && bookTrigger) return bookTrigger.start;
  const letterPosition = letterScene?.positionFor(section);
  if (letterPosition !== undefined) return letterPosition;
  const clockPosition = clockScene?.positionFor(section);
  if (clockPosition !== undefined) return clockPosition;
  return section.getBoundingClientRect().top + window.scrollY;
}

function revealItem(index, immediate = false) {
  const ratio = clamp(index, 0, memories.length - 1) / (memories.length - 1);
  if (desktopTimeline && bookTrigger) {
    goToY(bookTrigger.start + bookTravel.intro + bookTravel.slide * ratio, immediate);
  } else {
    viewport.scrollTo({ left: horizontalDistance() * ratio, behavior: immediate || reducedMotion.matches ? 'instant' : 'smooth' });
  }
}

previousButton.addEventListener('click', () => revealItem(activeIndex - 1));
nextButton.addEventListener('click', () => revealItem(activeIndex + 1));
viewport.addEventListener('scroll', () => {
  if (!desktopTimeline) showProgress(viewport.scrollLeft / (horizontalDistance() || 1));
}, { passive: true });

memoryList.addEventListener('focusin', (event) => {
  const card = event.target.closest('[data-memory]');
  if (!card || !desktopTimeline) return;
  const frame = viewport.getBoundingClientRect();
  const bounds = card.getBoundingClientRect();
  if (bounds.left < frame.left || bounds.right > frame.right) {
    revealItem(Number(card.dataset.memory), true);
  }
});

document.querySelectorAll('a[href^="#"]').forEach((link) => {
  link.addEventListener('click', (event) => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    const target = document.getElementById(link.hash.slice(1));
    if (!target) return;
    event.preventDefault();
    if (target === ending && bookTrigger) goToY(bookTrigger.end - 2, false, 1.7);
    else goToY(getChapterPosition(target));
  });
});

function openDialog(dialog, opener) {
  dialogOpener = opener;
  lenis?.stop();
  dialog.showModal();
  if (!reducedMotion.matches) {
    window.Motion?.animate(dialog, { opacity: [0, 1], scale: [.97, 1] }, { duration: .24, ease: 'easeOut' });
  }
}

for (const dialog of [memoryDialog, photoDialog]) {
  dialog.addEventListener('close', () => {
    lenis?.start();
    dialogOpener?.focus({ preventScroll: true });
  });
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });
}

function showGalleryPhoto() {
  const [name, description] = activeMemory.photos[galleryIndex];
  const image = memoryDialog.querySelector('[data-memory-image]');
  image.src = photoPath(name);
  image.alt = description;
  memoryDialog.querySelector('[data-gallery-controls]').hidden = activeMemory.photos.length < 2;
  memoryDialog.querySelector('[data-gallery-position]').textContent = `${galleryIndex + 1} / ${activeMemory.photos.length}`;
  memoryDialog.querySelector('[data-gallery-previous]').disabled = galleryIndex === 0;
  memoryDialog.querySelector('[data-gallery-next]').disabled = galleryIndex === activeMemory.photos.length - 1;
}

memoryList.addEventListener('click', (event) => {
  const button = event.target.closest('[data-memory]');
  if (!button) return;
  activeMemory = memories[Number(button.dataset.memory)];
  galleryIndex = 0;
  const date = memoryDialog.querySelector('[data-memory-date]');
  date.dateTime = activeMemory.date;
  date.textContent = displayDate(activeMemory.date);
  memoryDialog.querySelector('#memory-title').textContent = activeMemory.title;
  memoryDialog.querySelector('[data-memory-story]').textContent = activeMemory.story;
  showGalleryPhoto();
  openDialog(memoryDialog, button);
});

memoryDialog.querySelector('[data-close]').addEventListener('click', () => memoryDialog.close());
memoryDialog.querySelector('[data-gallery-previous]').addEventListener('click', () => { galleryIndex -= 1; showGalleryPhoto(); });
memoryDialog.querySelector('[data-gallery-next]').addEventListener('click', () => { galleryIndex += 1; showGalleryPhoto(); });

function setupTimelineReveal(gsap) {
  const rise = { autoAlpha: 0, y: 21 };
  const settle = { autoAlpha: 1, y: 0 };

  gsap.timeline({
    scrollTrigger: { trigger: book, start: 'top 93%', end: 'top 0%', scrub: .74 },
    defaults: { duration: .3, ease: 'power2.out' },
  })
    .fromTo('.timeline-heading > *', rise, { ...settle, stagger: .12 }, 0)
    .fromTo(viewport, { autoAlpha: 0, y: 24 }, { ...settle, duration: .37 }, .45)
    .fromTo('.timeline-controls', rise, settle, .68);
}

function usesNativeStoryWheel(deltaY) {
  const y = window.scrollY;
  const crossesAlbum = bookTrigger
    && Math.max(y, y + deltaY) >= bookTrigger.start
    && Math.min(y, y + deltaY) <= bookTrigger.start + bookTravel.intro;
  return crossesAlbum || letterScene?.usesNativeWheel(deltaY) || clockScene?.usesNativeWheel(deltaY);
}

function setupMotion() {
  const { gsap, ScrollTrigger, Lenis } = window;
  if (!gsap || !ScrollTrigger) return;
  gsap.registerPlugin(ScrollTrigger);
  const responsive = gsap.matchMedia();

  responsive.add({
    animate: '(prefers-reduced-motion: no-preference)',
    wide: '(min-width: 781px) and (pointer: fine)',
    fitsBook: '(min-height: 590px)',
  }, ({ conditions }) => {
    if (!conditions.animate) return;
    desktopTimeline = conditions.wide && conditions.fitsBook;
    let updateScroll;
    if (conditions.wide && Lenis) {
      lenis = new Lenis({
        autoRaf: false,
        syncTouch: false,
        smoothWheel: true,
        virtualScroll: ({ deltaY, event }) => event.type !== 'wheel' || !usesNativeStoryWheel(deltaY),
      });
      lenis.on('scroll', ScrollTrigger.update);
      updateScroll = (seconds) => lenis?.raf(seconds * 1000);
      gsap.ticker.add(updateScroll);
    }

    const cleanOpening = conditions.fitsBook ? setupOpening(gsap, ScrollTrigger, goToY) : undefined;
    letterScene = conditions.fitsBook ? setupLetterOpening(gsap, ScrollTrigger) : undefined;
    const cleanProfiles = letterScene ? undefined : setupProfileReveals(gsap);
    clockScene = setupClockScene(gsap, ScrollTrigger);

    let pageCurl;
    let albumEntrance;
    if (conditions.fitsBook) {
      book.classList.add('cinematic');
      book.classList.toggle('desktop-story', desktopTimeline);
      hint.textContent = desktopTimeline ? 'Cuộn để xem các kỷ niệm' : 'Vuốt ngang để xem ảnh. Cuộn xuống để lật trang';
      ending.inert = true;
      paper.inert = true;
      albumEntrance = setupAlbumEntrance(gsap, stage, timelinePage);
      pageCurl = createPageCurl(stage, paper, timelinePage, viewport, ribbon);
      bookTravel = measureBook();
      let distance = horizontalDistance();
      const playhead = { progress: 0 };
      const moveTrack = gsap.quickSetter(track, 'x', 'px');
      const easeTurn = gsap.parseEase('sine.inOut');
      let entranceProgress = 0;
      let turn = 0;

      function renderEntrance(trigger, refresh = false) {
        const progress = clamp(trigger.progress * bookTravel.total / bookTravel.intro, 0, 1);
        if (!refresh && progress === entranceProgress) return;
        entranceProgress = progress;
        albumEntrance.render(progress);
        paper.inert = progress < 1 || turn > 0;
      }

      function renderBook() {
        const position = playhead.progress * bookTravel.total;
        if (desktopTimeline) {
          const slide = clamp((position - bookTravel.intro) / bookTravel.slide, 0, 1);
          moveTrack(-distance * slide);
          showProgress(slide);
        }

        turn = clamp((position - bookTravel.turnStart) / bookTravel.turnLength, 0, 1);
        pageCurl.render(easeTurn(turn));
        paper.inert = entranceProgress < 1 || turn > 0;
        ending.inert = turn < .94;
      }

      const animation = gsap.to(playhead, { progress: 1, duration: 1, ease: 'none', onUpdate: renderBook });
      bookTrigger = ScrollTrigger.create({
        trigger: book, pin: stage, start: 'top top',
        end: () => {
          distance = horizontalDistance();
          bookTravel = measureBook();
          albumEntrance.refresh();
          return `+=${bookTravel.total}`;
        },
        animation, scrub: .84, anticipatePin: 1,
        onUpdate: renderEntrance,
        onRefresh(trigger) {
          renderEntrance(trigger, true);
          renderBook();
        },
      });
      const refresh = () => ScrollTrigger.refresh();
      document.fonts?.ready.then(() => { if (bookTrigger) refresh(); });
      requestAnimationFrame(refresh);
    } else {
      setupTimelineReveal(gsap);
    }

    return () => {
      cleanOpening?.();
      letterScene?.cleanup();
      letterScene = undefined;
      cleanProfiles?.();
      clockScene.cleanup();
      clockScene = undefined;
      if (updateScroll) gsap.ticker.remove(updateScroll);
      lenis?.destroy();
      lenis = undefined;
      bookTrigger = undefined;
      albumEntrance?.cleanup();
      pageCurl?.destroy();
      track.style.removeProperty('transform');
      desktopTimeline = false;
      paper.inert = false;
      ending.inert = false;
      book.classList.remove('cinematic', 'desktop-story');
      hint.textContent = 'Vuốt ngang hoặc dùng mũi tên để xem ảnh';
      showProgress(viewport.scrollLeft / (horizontalDistance() || 1));
    };
  });
}

function setupCounter() {
  const start = new Date(Date.UTC(2025, 1, 14));
  const formatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: 'numeric', day: 'numeric' });
  const dayMs = 86400000;
  function anchoredMonth(offset) {
    const year = start.getUTCFullYear();
    const month = start.getUTCMonth() + offset;
    const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    return Date.UTC(year, month, Math.min(start.getUTCDate(), lastDay));
  }
  function render() {
    const parts = Object.fromEntries(formatter.formatToParts().map(({ type, value }) => [type, Number(value)]));
    const today = Date.UTC(parts.year, parts.month - 1, parts.day);
    let months = Math.max(0, (parts.year - start.getUTCFullYear()) * 12 + parts.month - 1 - start.getUTCMonth());
    if (months && anchoredMonth(months) > today) months -= 1;
    document.querySelector('[data-days]').textContent = pad(Math.max(0, (today - anchoredMonth(months)) / dayMs));
    document.querySelector('[data-months]').textContent = pad(months % 12);
    document.querySelector('[data-years]').textContent = pad(Math.floor(months / 12));
  }
  render();
  setInterval(render, 60000);
}

function setupDrift() {
  const layer = document.querySelector('.drift-layer');
  const toggle = document.querySelector('[data-motion-toggle]');
  const elements = [...layer.children];
  const seeds = [[.08, .2, -30, 24], [.94, .13, 32, 22], [.05, .63, -29, -22], [.95, .71, 35, -24], [.18, .88, 30, 24], [.87, .49, -26, 23], [.82, .29, 22, -28]];
  const items = elements.map((element, index) => {
    const [fractionX, fractionY, vx, vy] = seeds[index];
    return { element, fractionX, fractionY, vx, vy, x: null, y: null };
  });
  let manualPause = reducedMotion.matches;
  let visible = false;
  let previousTime = 0;
  let frame = 0;
  let bounds;

  function reflect(position, velocity, min, max, seconds) {
    const next = position + velocity * seconds;
    if (max <= min) return [min, velocity];
    if (next < min) return [clamp(2 * min - next, min, max), Math.abs(velocity)];
    if (next > max) return [clamp(2 * max - next, min, max), -Math.abs(velocity)];
    return [next, velocity];
  }
  function paint(item) {
    item.element.style.transform = `translate3d(${item.x.toFixed(1)}px,${item.y.toFixed(1)}px,0)`;
  }
  function fit() {
    const rect = layer.getBoundingClientRect();
    const minY = clamp(-rect.top, 0, rect.height);
    const maxY = clamp(window.innerHeight - rect.top - 28, minY, Math.max(minY, rect.height - 28));
    bounds = [Math.max(0, rect.width - 28), minY, maxY];
    for (const item of items) {
      item.x = clamp(item.x ?? bounds[0] * item.fractionX, 0, bounds[0]);
      item.y = clamp(item.y ?? minY + (maxY - minY) * item.fractionY, minY, maxY);
      paint(item);
    }
  }
  function loop(time) {
    const delta = previousTime ? Math.min((time - previousTime) / 1000, .045) : 0;
    previousTime = time;
    for (const item of items) {
      [item.x, item.vx] = reflect(item.x, item.vx, 0, bounds[0], delta);
      [item.y, item.vy] = reflect(item.y, item.vy, bounds[1], bounds[2], delta);
      paint(item);
    }
    frame = requestAnimationFrame(loop);
  }
  function sync() {
    toggle.textContent = manualPause ? 'Phát chuyển động' : 'Tạm dừng nền';
    if (!manualPause && visible && !document.hidden) {
      if (!frame) frame = requestAnimationFrame(loop);
    } else if (frame) {
      cancelAnimationFrame(frame);
      frame = 0;
      previousTime = 0;
    }
  }

  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible) { fit(); layer.classList.add('is-ready'); }
    sync();
  }).observe(layer);
  window.addEventListener('scroll', () => { if (visible) fit(); }, { passive: true });
  window.addEventListener('resize', () => { if (visible) fit(); }, { passive: true });
  document.addEventListener('visibilitychange', sync);
  reducedMotion.addEventListener('change', () => { manualPause = reducedMotion.matches; sync(); });
  toggle.addEventListener('click', () => { manualPause = !manualPause; sync(); });
  sync();
}

function setupPhotoEditor() {
  const editButton = document.querySelector('[data-edit-photos]');
  const select = photoDialog.querySelector('[data-photo-select]');
  const caption = photoDialog.querySelector('[data-photo-caption]');
  const fileInput = photoDialog.querySelector('[data-photo-file]');
  const status = photoDialog.querySelector('[data-photo-status]');
  const sliders = [...photoDialog.querySelectorAll('[data-photo-edit]')];
  const photos = [...document.querySelectorAll('[data-photo]')].map((figure) => ({
    figure, image: figure.querySelector('img'), caption: figure.querySelector('figcaption'),
    x: 50, y: 50, zoom: 100, angle: 0, url: null, request: 0,
  }));
  const selected = () => photos[Number(select.value)];

  function syncControls() {
    const photo = selected();
    for (const slider of sliders) slider.value = photo[slider.dataset.photoEdit];
    caption.value = photo.caption.textContent;
    fileInput.value = '';
    status.textContent = 'Thay đổi có hiệu lực đến khi tải lại trang.';
  }
  editButton.addEventListener('click', () => { syncControls(); openDialog(photoDialog, editButton); });
  select.addEventListener('change', syncControls);
  caption.addEventListener('input', () => { selected().caption.textContent = caption.value; });
  for (const slider of sliders) {
    slider.addEventListener('input', () => {
      const photo = selected();
      photo[slider.dataset.photoEdit] = Number(slider.value);
      photo.figure.style.setProperty('--pan-x', `${photo.x}%`);
      photo.figure.style.setProperty('--pan-y', `${photo.y}%`);
      photo.figure.style.setProperty('--zoom', photo.zoom / 100);
      photo.figure.style.setProperty('--adjust-tilt', `${photo.angle}deg`);
    });
  }
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    if (!file) return;
    const photo = selected();
    const request = ++photo.request;
    const url = URL.createObjectURL(file);
    try {
      const probe = new Image();
      probe.src = url;
      await probe.decode();
      if (photo.request !== request) { URL.revokeObjectURL(url); return; }
      if (photo.url) URL.revokeObjectURL(photo.url);
      photo.url = url;
      photo.image.src = url;
      photo.image.alt = 'Ảnh đã thay trong bản xem trước';
      if (photo === selected()) status.textContent = 'Đã thay ảnh trong bản xem trước.';
    } catch {
      URL.revokeObjectURL(url);
      if (photo === selected() && photo.request === request) status.textContent = 'Chưa đọc được ảnh. Hãy chọn tệp ảnh khác.';
    }
  });
}

showProgress(0);
setupCounter();
setupDrift();
setupPhotoEditor();
setupMotion();
setupStoryIndex(getChapterPosition, goToY);
