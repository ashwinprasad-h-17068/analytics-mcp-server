import AnalyticsClient from '../sdk/AnalyticsClient';

export const config = {
  CLIENTID: process.env.ANALYTICS_CLIENT_ID,
  CLIENTSECRET: process.env.ANALYTICS_CLIENT_SECRET,
  ORGID: process.env.ANALYTICS_ORG_ID
};

/** ACCOUNTS_SERVER_URL as a bare host; accepts it with or without a scheme. */
export const getAccountsHost = (): string =>
  (process.env.ACCOUNTS_SERVER_URL || "accounts.zoho.com")
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/+$/, "");

let analyticsClientInstance: AnalyticsClient | null = null;

export const hasAccessToken = (): boolean => Boolean(analyticsClientInstance?.accessToken);

/** Creates the shared client once a refresh token is available. `onRevoked` runs if Zoho stops accepting it. */
export const startSession = (refreshToken: string, onRevoked: () => void): AnalyticsClient => {
  const client = new AnalyticsClient(
    config.CLIENTID || "",
    config.CLIENTSECRET || "",
    refreshToken,
    process.env.ANALYTICS_SERVER_URL || undefined,
    getAccountsHost()
  );

  // Wrapped on the instance so that token refreshes made inside the SDK are covered too.
  const getOauth = client.getOauth.bind(client);
  client.getOauth = async () => {
    try {
      return await getOauth();
    } catch (err) {
      if ((err as { errorMessage?: string } | null)?.errorMessage !== "invalid_code") throw err;
      if (analyticsClientInstance === client) analyticsClientInstance = null;
      onRevoked();
      throw {
        errorCode: "invalid_code",
        errorMessage: "Zoho no longer accepts the stored sign-in (revoked or expired). Run the call again to sign in."
      };
    }
  };

  analyticsClientInstance = client;
  return client;
};

export const endSession = (): void => {
  analyticsClientInstance = null;
};

export const getAnalyticsClient = (): AnalyticsClient => {
  if (!analyticsClientInstance) {
    throw new Error("Not signed in to Zoho. Run the call again to sign in.");
  }
  return analyticsClientInstance;
};
