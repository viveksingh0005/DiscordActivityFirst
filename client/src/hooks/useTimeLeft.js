import { useEffect, useState } from "react";

// Milliseconds until endsAt, updated ten times a second
export const useTimeLeft = (endsAt) => {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(interval);
  }, []);

  return Math.max(0, (endsAt || 0) - now);
};
