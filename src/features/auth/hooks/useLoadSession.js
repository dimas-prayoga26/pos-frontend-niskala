import { useDispatch, useSelector } from "react-redux";
import { getUserData } from "../api";
import { useEffect, useRef, useState } from "react";
import { removeUser, setUser } from "../userSlice";
import { useLocation, useNavigate } from "react-router-dom";

// Waits between tries while the server can't be reached (the last one repeats).
export const SESSION_RETRY_DELAYS_MS = [1000, 2000, 4000, 8000];

// Only the server saying "not logged in" ends the session. A busy server
// (429/503/508), a 500 or no connection at all does not.
const isLoggedOut = (error) => error?.response?.status === 401;

// Restores the session from the auth cookie on every navigation; redirects to
// /auth when the cookie is missing or expired. When the server can't be
// reached it keeps the session it has, or on a fresh load keeps trying.
// Returns { isLoading, isReconnecting }.
const useLoadSession = () => {
  const dispatch = useDispatch();
  const location = useLocation();
  const navigate = useNavigate();
  const isAuth = useSelector((state) => state.user.isAuth);
  const isAuthRef = useRef(isAuth);
  isAuthRef.current = isAuth;
  const [isLoading, setIsLoading] = useState(true);
  const [isReconnecting, setIsReconnecting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let retryTimer;

    const fetchUser = async (attempt = 0) => {
      try {
        const { data } = await getUserData();
        if (cancelled) return;
        const { _id, name, email, phone, role } = data.data;
        dispatch(setUser({ _id, name, email, phone, role }));
      } catch (error) {
        if (cancelled) return;
        if (isLoggedOut(error)) {
          dispatch(removeUser());
          if (location.pathname !== "/auth") {
            navigate("/auth");
          }
        } else if (!isAuthRef.current) {
          setIsReconnecting(true);
          const delay = SESSION_RETRY_DELAYS_MS[Math.min(attempt, SESSION_RETRY_DELAYS_MS.length - 1)];
          retryTimer = setTimeout(() => fetchUser(attempt + 1), delay);
          return;
        }
      }
      setIsReconnecting(false);
      setIsLoading(false);
    };

    fetchUser();
    return () => {
      cancelled = true;
      clearTimeout(retryTimer);
    };
  }, [dispatch, location.pathname, navigate]);

  return { isLoading, isReconnecting };
};

export default useLoadSession;
