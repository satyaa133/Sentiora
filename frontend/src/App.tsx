import { Suspense, lazy, type ReactNode } from "react";
import { BrowserRouter, Route, Routes, useLocation } from "react-router-dom";

import EchoMount from "./components/echo/EchoMount";
import ErrorBoundary from "./components/ErrorBoundary";
import PageMeta from "./components/PageMeta";
import ProtectedRoute from "./components/ProtectedRoute";
import OnboardingRoute from "./components/OnboardingRoute";
import { AuthProvider } from "./context/AuthContext";
import LandingPage from "./pages/LandingPage";
import { DASHBOARD_PATHS, INFO_PATHS } from "./routes";

// The landing page ships in the first bundle (it holds the LCP); every other
// page loads on demand so landing visitors don't download the app (DESIGN.md §11).
const DashboardHome = lazy(() => import("./pages/DashboardHome"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const Login = lazy(() => import("./pages/Login"));
const NotFound = lazy(() => import("./pages/NotFound"));
const Onboarding = lazy(() => import("./pages/Onboarding"));
const Pricing = lazy(() => import("./pages/Pricing"));
const PublicInfoPage = lazy(() => import("./pages/PublicInfoPage"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const SignUp = lazy(() => import("./pages/SignUp"));

// UI kit gallery, development builds only (tree-shaken from production).
const ComponentsGallery = import.meta.env.DEV
  ? lazy(() => import("./pages/dev/ComponentsGallery"))
  : null;

/** A crash on one page must not follow the user to the next. */
function RouteBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return <ErrorBoundary resetKey={pathname}>{children}</ErrorBoundary>;
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <PageMeta />
          <RouteBoundary>
            <Suspense fallback={<div className="min-h-screen bg-bg" />}>
              <Routes>
                <Route path="/">
                  <Route index element={<LandingPage />} />
                  <Route path="login" element={<Login />} />
                  <Route path="signup" element={<SignUp />} />
                  <Route path="forgot-password" element={<ForgotPassword />} />
                  <Route path="reset-password" element={<ResetPassword />} />
                  <Route path="pricing" element={<Pricing />} />
                  {INFO_PATHS.map((path) => (
                    <Route
                      key={path}
                      path={path}
                      element={<PublicInfoPage path={`/${path}`} />}
                    />
                  ))}
                  <Route
                    path="onboarding"
                    element={
                      <OnboardingRoute>
                        <Onboarding />
                      </OnboardingRoute>
                    }
                  />
                  {/* Every app tab renders the same shell; DashboardHome picks the view from the path. */}
                  <Route
                    element={
                      <ProtectedRoute>
                        <DashboardHome />
                      </ProtectedRoute>
                    }
                  >
                    {/* element={null}: the shell renders the view, not an <Outlet />. */}
                    {DASHBOARD_PATHS.map((path) => (
                      <Route key={path} path={path} element={null} />
                    ))}
                  </Route>
                  {ComponentsGallery ? (
                    <Route
                      path="dev/components"
                      element={
                        <Suspense fallback={null}>
                          <ComponentsGallery />
                        </Suspense>
                      }
                    />
                  ) : null}
                  <Route path="*" element={<NotFound />} />
                </Route>
              </Routes>
            </Suspense>
          </RouteBoundary>
          <ErrorBoundary scope="silent">
            <EchoMount />
          </ErrorBoundary>
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
