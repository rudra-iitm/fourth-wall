import { useEffect, useState } from "react";

export function App() {
  const [count, setCount] = useState(0);

  // Persist the counter in extension storage so it survives popup reopens.
  useEffect(() => {
    chrome.storage.local.get("count").then((result) => {
      if (typeof result.count === "number") {
        setCount(result.count);
      }
    });
  }, []);

  const increment = () => {
    setCount((prev) => {
      const next = prev + 1;
      void chrome.storage.local.set({ count: next });
      return next;
    });
  };

  return (
    <main className="popup">
      <h1>Fourthwall</h1>
      <p className="subtitle">Your Chrome extension is running.</p>
      <button type="button" onClick={increment}>
        Clicked {count} {count === 1 ? "time" : "times"}
      </button>
    </main>
  );
}
