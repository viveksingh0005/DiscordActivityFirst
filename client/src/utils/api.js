// Long enough for a server that has to wake up first
const TIMEOUT_MS = 60000;

// Calls our server and returns its answer. Every failure becomes an Error with a
// message that can be shown to the player.
export const api = async (path, { method = "GET", body, timeout = TIMEOUT_MS } = {}) => {
  const token = localStorage.getItem("token");
  let response;
  let data;

  try {
    response = await fetch(`/.proxy/api${path}`, {
      method,
      headers: {
        ...(token && { Authorization: `Bearer ${token}` }),
        ...(body && { "Content-Type": "application/json" }),
      },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(timeout),
    });
    data = await response.json();
  } catch (error) {
    // No connection, or an error page instead of JSON because the server is down
    console.error(`${method} ${path} failed:`, response?.status, error);
    throw new Error("Can't reach the server. Try again in a moment.", { cause: error });
  }

  if (!response.ok) {
    throw new Error(data.message || "Something went wrong. Try again.");
  }

  return data;
};
