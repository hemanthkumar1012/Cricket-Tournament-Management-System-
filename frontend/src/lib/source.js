import { practiceApi } from "../practice/tournament";

export const source = { practice: false, personal: false, temporary: false, reason: "" };

export function openPractice(reason) {
  let storage;
  try {
    localStorage.setItem("cricpulse.check", "1");
    localStorage.removeItem("cricpulse.check");
    storage = localStorage;
  } catch {
    source.temporary = true;
  }
  source.practice = true;
  source.reason = reason;
  source.personal = new URLSearchParams(location.search).get("practice") === "mine";
  try {
    return practiceApi(storage, source.personal);
  } catch {
    source.temporary = true;
    return practiceApi(undefined, source.personal);
  }
}
