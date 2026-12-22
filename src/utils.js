export const m = () => Date.now(),
  clamp = (x, a, b) => Math.max(a, Math.min(b, x)),
  fmt = (n) => Math.floor(Math.max(0, n || 0)).toLocaleString("ko-KR"),
  short = (n) => {
    n = Math.max(0, n || 0);
    return n >= 1e12
      ? (n / 1e12).toFixed(2) + "조"
      : n >= 1e8
        ? (n / 1e8).toFixed(2) + "억"
        : n >= 1e5
          ? (n / 1e4).toFixed(1) + "만"
          : fmt(n);
  },
  esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (x) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[x],
    );
