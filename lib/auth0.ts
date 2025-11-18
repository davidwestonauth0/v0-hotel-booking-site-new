import { Auth0Client } from "@auth0/nextjs-auth0/server"

export const auth0 = new Auth0Client({
  authorizationParameters: {
    scope: "openid profile email",
  },

    async beforeSessionSaved(session, idToken) {

      // 1. Add your custom attribute to the user object
      console.log(idToken);

      // Example: You can also access claims from the idToken if needed
      // session.user.providerInfo = idToken.sub;

      // 2. CRITICAL: You must return the modified session
      return session;
    }

});
