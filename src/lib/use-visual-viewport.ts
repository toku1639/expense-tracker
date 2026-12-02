"use client";

import { useSyncExternalStore } from "react";

// iPhone ではキーボードが出ても画面の高さが変わらず、下に固定したボタンがキーボードの裏に隠れる。
// 「実際に見えている範囲」（visualViewport）を読み、シートをその範囲に収めるために使う。

function subscribe(onChange: () => void) {
  const viewport = window.visualViewport;
  if (!viewport) {
    return () => undefined;
  }
  const handle = () => {
    // キーボードが閉じたら、iPhone が勝手にずらした画面の位置を戻す
    if (viewport.height >= window.innerHeight - 1 && window.scrollY !== 0) {
      window.scrollTo(0, 0);
    }
    onChange();
  };
  viewport.addEventListener("resize", handle);
  viewport.addEventListener("scroll", handle);
  return () => {
    viewport.removeEventListener("resize", handle);
    viewport.removeEventListener("scroll", handle);
  };
}

function getSnapshot() {
  const viewport = window.visualViewport;
  return viewport ? `${Math.round(viewport.offsetTop)}:${Math.round(viewport.height)}` : "";
}

function getServerSnapshot() {
  return "";
}

/** 見えている範囲に合わせた位置と高さ（style にそのまま渡せる形）。分からないときは undefined */
export function useVisibleViewportStyle(): React.CSSProperties | undefined {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  if (!snapshot) {
    return undefined;
  }
  const [top, height] = snapshot.split(":").map(Number);
  return { top, height, bottom: "auto" };
}
