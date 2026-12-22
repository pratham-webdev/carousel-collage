import { useEffect } from "react";

const APP = "Carousel Collage";

/** Name the browser tab after the page; without a page name, just the app. */
export function usePageTitle(page?: string) {
  useEffect(() => {
    document.title = page ? `${page} | ${APP}` : APP;
  }, [page]);
}
