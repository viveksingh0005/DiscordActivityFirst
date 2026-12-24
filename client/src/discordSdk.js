import { DiscordSDK } from "@discord/embedded-app-sdk";
import { api } from "./utils/api";

const clientId = import.meta.env.VITE_DISCORD_CLIENT_ID;
const discordSdk = new DiscordSDK(clientId);

let accessToken = null;
export const getAccessToken = () => accessToken;

export const initializeDiscord = async () => {
  try {
    if (!clientId) throw new Error("VITE_DISCORD_CLIENT_ID is undefined");

    await discordSdk.ready();

    const { code } = await discordSdk.commands.authorize({
      client_id: clientId,
      response_type: "code",
      state: "",
      prompt: "none",
      scope: ["identify"],
    });

    if (!code) throw new Error("Discord did not return an authorization code");

    const data = await api("/auth/discord", { method: "POST", body: { code } });

    localStorage.setItem("token", data.token);
    localStorage.setItem("user", JSON.stringify(data.user));

    if (data.access_token) {
      accessToken = data.access_token;
      await discordSdk.commands.authenticate({ access_token: data.access_token });
    } else {
      console.error("Backend did not return access_token — share feature won't work");
    }

    return { instanceId: discordSdk.instanceId };
  } catch (error) {
    console.error("Discord auth error:", error);
    throw error;
  }
};

export default discordSdk;