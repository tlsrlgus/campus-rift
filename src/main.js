import("./game.js").catch((error) => {
  const status = document.getElementById("startupError");
  status.hidden = false;
  status.textContent =
    "게임을 시작하지 못했습니다. 페이지를 새로고침해 주세요.";
  console.error(error);
});
