import React, { useEffect } from "react";

import { useGetCurrentUser } from "@oc-mui/query";

import { useAuth } from "./AuthContext";
import { isAuthenticationError } from "./isAuthenticationError";
import { takeReturnTarget } from "./returnTarget";

/**
 * AuthInitializer component that automatically fetches user data
 * and updates the authentication context when the app loads.
 * This should be placed inside the AuthProvider.
 */
export const AuthInitializer: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { data: userData, isLoading, error } = useGetCurrentUser();
  const { setUser } = useAuth();

  useEffect(() => {
    if (!isLoading && !error && userData) {
      // Update the auth context with the fetched user data
      setUser(userData);
    } else if (!isLoading && error) {
      // Only clear user data for actual authentication errors
      // Preserve user state for network errors, server errors, etc.
      if (isAuthenticationError(error)) {
        setUser(undefined);
      }
      // Don't clear user data for network/server errors - user might still be logged in
    }
  }, [userData, isLoading, error, setUser]);

  // Back from an external identity provider: go to the page the user asked
  // for before the sign-in (remembered by the login route), once.
  useEffect(() => {
    if (isLoading || error || !userData) return;
    const user = userData.currentUser;
    const signedIn = Boolean(
      user && user.userRole !== "ROLE_USER_ANONYMOUS" && user.username !== "anonymous",
    );
    if (!signedIn) return;
    const target = takeReturnTarget();
    if (target && target !== window.location.pathname + window.location.search) {
      window.location.replace(target);
    }
  }, [userData, isLoading, error]);

  // Render children immediately - authentication state will update asynchronously
  return <>{children}</>;
};
