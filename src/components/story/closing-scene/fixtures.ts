import type { HomeCopySlot } from "../../../lib/story/fields";

export const asset = (name: string) => `/story/closing/${name}.webp`;

export function closingOptions(query: URLSearchParams) {
  const count = query.get("count");
  return {
    dark: query.get("theme") === "dark",
    count: count === "0" || count === "1" || count === "3" || count === "12" ? Number(count) : 6,
    stress: query.has("stress"),
    editing: query.has("edit"),
    error: query.has("error"),
    endingPhoto: query.get("ending") !== "text",
    poster: query.has("poster"),
  };
}

const copy: Partial<Record<HomeCopySlot, string>> = {
  timeline: "Tụi mình đã",
  timelineAccent: "trải qua cùng nhau…",
  ending: "Đó là khoảng thời gian",
  endingAccent: "tuyệt vời nhất của tớ.",
  endingNote: "Từng khoảnh khắc nhỏ khi có cậu bên mình.",
  thanks: "Cảm ơn mọi người",
  thanksAccent: "đã xem.",
  thanksNote: "Thương mến, từ hai đứa mình.",
};

export function heading(key: HomeCopySlot) {
  return copy[key] ?? "";
}

const entries = [
  ["Một sáng ở Đà Lạt", "Mở cửa sổ ra là thấy sương còn vương trên ngọn thông.", "Rừng thông trong sương sớm"],
  ["Đường về có nắng", "Đi thêm một đoạn nữa chỉ để ngắm trời đổi màu.", "Nắng chiều trên những tầng núi"],
  ["Bên kia thung lũng", "Tụi mình đứng nhìn nắng dần tràn qua sườn đồi.", "Nắng nhẹ tràn qua thung lũng"],
  ["Giữa mùa mưa", "Tạnh mưa rồi mà tụi mình vẫn nán lại thêm một chút.", "Sườn đồi xanh sau mưa"],
  ["Một tối chỉ có hai đứa", "Chưa vội về, cứ đứng ngắm ánh trăng lên.", "Trăng lên qua mây trên sườn đồi"],
  ["Chờ trời sáng", "Giữ lại tấm này để nhớ lần đầu mình thức cùng nhau tới sáng.", "Trời xanh thẫm trên rặng thông"],
] as const;

export function sampleMemories(count: number, stress: boolean) {
  return Array.from({ length: count }, (_, index) => {
    const variant = index % entries.length;
    const [title, summary, alt] = entries[variant];
    return {
      id: `sample-${index + 1}`,
      title: stress && index === 0 ? "Hôm ấy hai đứa mình đi qua rừng thông, chờ mưa tạnh rồi tìm đường về căn nhà cũ." : title,
      summary: stress && index === 0 ? `${summary} ${entries.map((entry) => entry[1]).join(" ")}`.slice(0, 200) : summary,
      date: `2025-${String(index + 1).padStart(2, "0")}-09`,
      url: stress && index === 1 ? undefined : asset(`memory-${variant + 1}`),
      alt,
    };
  });
}
