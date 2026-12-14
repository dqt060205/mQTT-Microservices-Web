import { useCallback, useEffect, useRef, useState } from 'react';

export function useInfiniteList(loadPage, { enabled = true, firstPage = 1 } = {}) {
  const [state, setState] = useState(null);
  const pending = useRef(null);

  const getPage = useCallback(async (page, reset = false) => {
    if (!enabled || (!reset && pending.current?.source === loadPage)) return;
    const request = { source: loadPage };
    pending.current = request;
    const keepResult = (current) => current?.source === loadPage ? current.result : null;
    setState((current) => ({ source: loadPage, result: reset ? null : keepResult(current), loading: true }));
    try {
      const response = await loadPage(page);
      if (pending.current !== request) return;
      setState((current) => {
        const items = new Map((keepResult(current)?.items ?? []).map((item) => [item.id, item]));
        for (const item of response.items ?? response.data) items.set(item.id, item);
        return { source: loadPage, result: { ...response, items: [...items.values()] }, loading: false };
      });
    } catch (error) {
      if (pending.current === request) {
        setState((current) => ({ source: loadPage, result: keepResult(current), error: error.message, loading: false }));
      }
    } finally {
      if (pending.current === request) pending.current = null;
    }
  }, [enabled, loadPage]);

  useEffect(() => {
    getPage(firstPage, true);
    return () => {
      if (pending.current?.source === loadPage) pending.current = null;
    };
  }, [firstPage, getPage, loadPage]);

  const current = state?.source === loadPage ? state : null;
  const info = current?.result?.pagination;
  const hasMore = Boolean(info && info.page < info.totalPages);
  const loadNext = useCallback(() => getPage(info ? info.page + 1 : firstPage), [firstPage, getPage, info]);
  return {
    result: current?.result,
    error: current?.error,
    loading: enabled && (current?.loading ?? true),
    hasMore,
    loadNext,
    reload: () => getPage(firstPage, true),
  };
}

export default function ListContinuation({ result, error, loading, hasMore, loadNext, endMessage, emptyMessage }) {
  const marker = useRef(null);
  useEffect(() => {
    if (error || loading || !hasMore || !marker.current || !('IntersectionObserver' in window)) return undefined;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) loadNext();
    }, { rootMargin: '0px 0px 180px 0px' });
    observer.observe(marker.current);
    return () => observer.disconnect();
  }, [error, loading, hasMore, loadNext]);

  return (
    <div className="list-continuation" ref={marker}>
      {error && <><p role="alert" className="state error">{error}</p><button type="button" className="btn btn-light" onClick={loadNext}>Thử lại</button></>}
      {!error && loading && <p role="status">{result ? 'Đang tải thêm…' : 'Đang tải…'}</p>}
      {!error && !loading && hasMore && <button type="button" className="btn btn-light" onClick={loadNext}>Tải thêm</button>}
      {!error && !loading && result && !hasMore && (result.items.length ? endMessage : emptyMessage) && (
        <p role="status">{result.items.length ? endMessage : emptyMessage}</p>
      )}
    </div>
  );
}
