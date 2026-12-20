import { useEffect, useState } from "react";
import { api } from "../lib/api";

const defaultFeeds = ["matches", "teams", "standings"];

export default function useTournament(feeds = defaultFeeds) {
  const [data, setData] = useState({});
  const [failed, setFailed] = useState([]);
  const [refreshing, setRefreshing] = useState(true);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    let disposed = false;
    let timer;
    let busy = false;

    async function load() {
      if (busy || document.hidden) return;
      clearTimeout(timer);
      busy = true;
      setRefreshing(true);
      const updates = {};
      const errors = [];
      await Promise.all(
        feeds.map(async (feed) => {
          try {
            const items = await api[feed]();
            if (!Array.isArray(items)) throw new Error("Invalid tournament response");
            updates[feed] = items;
          } catch {
            errors.push(feed);
          }
        }),
      );
      if (disposed) return;
      setData((previous) => ({ ...previous, ...updates }));
      setFailed(errors);
      setRefreshing(false);
      busy = false;
      timer = setTimeout(load, 30000);
    }

    load();
    document.addEventListener("visibilitychange", load);
    return () => {
      disposed = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", load);
    };
  }, [revision, feeds]);

  return { ...data, failed, refreshing, refresh: () => setRevision((n) => n + 1) };
}
