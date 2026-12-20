import { practiceApi } from "../practice/tournament";

export const source = { practice: false, temporary: false, reason: "" };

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
  try {
    return practiceApi(storage);
  } catch {
    source.temporary = true;
    return practiceApi();
  }
}
