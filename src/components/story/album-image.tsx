type ImageProps = {
  src: string;
  alt: string;
  width?: number;
  height?: number;
  className?: string;
  hidden?: boolean;
};

export function AlbumPhotoPreview({ src, className }: { src: string; className?: string }) {
  return <span className={className} data-home-photo-preview="" aria-hidden="true"
    style={{ backgroundImage: `url("${src}")` }} />;
}

const escapeAttribute = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;");

export function AlbumImage({
  src,
  alt,
  phase,
  ...props
}: ImageProps & { phase: "essential" | "background" }) {
  if (phase === "essential") {
    // The picture supplies the URL before hydration without React assigning img.src twice.
    return (
      <picture className="album-essential-picture">
        <source srcSet={src} />
        <img
          {...props}
          alt={alt}
          loading="eager"
          fetchPriority="low"
          data-album-essential
          data-album-image
        />
      </picture>
    );
  }
  const { className, width, height } = props;
  // A noscript string stays inert on both a full load and a client navigation.
  const fallback = `<img src="${escapeAttribute(src)}" alt="${escapeAttribute(alt)}" class="${escapeAttribute(className ?? "")}"${width ? ` width="${width}"` : ""}${height ? ` height="${height}"` : ""} loading="lazy">`;
  return (
    <>
      <img {...props} alt={alt} data-album-src={src} data-album-image />
      <noscript dangerouslySetInnerHTML={{ __html: fallback }} />
    </>
  );
}
