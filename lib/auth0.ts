import { Auth0Client } from "@auth0/nextjs-auth0/server"
import { NextResponse } from 'next/server'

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
    },

async onCallback(error, context, session) {
    // redirect the user to a custom error page
    if (error) {
        console.log("in error")
        console.log(error.cause)
        if (error.cause.toString().includes("client requires organization membership")) {
              return NextResponse.redirect(
                new URL(`https://hotelzero.westondemos.co.uk/auth/login`)
              );
        } else {
      return NextResponse.redirect(
        new URL(`/error?error=${error.message}`, process.env.APP_BASE_URL)
      );
    }
    }

    console.log(session.user);

    if (session.user.org_id) {
                  return NextResponse.redirect(
                    new URL(`https://b2b.hotelzero.westondemos.co.uk/auth/login?organisation=${session.user.org_id}`)
                  );
    } else {
    //console.log(context)

        // complete the redirect to the provided returnTo URL
        return NextResponse.redirect(
          new URL(context.returnTo || "/", process.env.APP_BASE_URL)
        );
    }
  }


});
