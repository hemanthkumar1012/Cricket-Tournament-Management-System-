import { source } from "../lib/source";
import { useEffect, useState } from "react";

const storageKey = () =>
  source.personal
    ? "cricpulse.personal.saved"
    : source.practice
      ? "cricpulse.practice.saved"
      : "cricpulse.savedMatches";

function readSaved() {
  try {
    const ids = JSON.parse(localStorage.getItem(storageKey()));
    return Array.isArray(ids) ? ids : [];
  } catch {
    return [];
  }
}

export default function useSavedMatches() {
  const [saved, setSaved] = useState(readSaved);
  const [temporary, setTemporary] = useState(false);

  useEffect(() => {
    function sync(event) {
      if (!temporary && (event.key === storageKey() || event.key === null)) setSaved(readSaved());
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [temporary]);

  function toggle(id) {
    const next = saved.includes(id) ? saved.filter((value) => value !== id) : [...saved, id];
    setSaved(next);
    try {
      localStorage.setItem(storageKey(), JSON.stringify(next));
      setTemporary(false);
    } catch {
      setTemporary(true);
    }
  }

  return { saved, toggle, temporary };
}
