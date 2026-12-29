import React from 'react';
import { loginPath } from '@/utils/loginPath';
import { supportAPI } from '@/services/api/supportAPI';
import { FaRedoAlt, FaExclamationTriangle } from 'react-icons/fa';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, errorInfo) {
    console.error("ErrorBoundary caught an unhandled error:", error, errorInfo);

    // If chunk or module loading failed (e.g. new deployment or stale dev module), clear caches and reload
    const msg = error?.message || "";
    const isChunkError =
      msg.includes("Failed to fetch dynamically imported module") ||
      msg.includes("Importing a module script failed") ||
      msg.includes("error loading dynamically imported module") ||
      msg.includes("does not provide an export named") ||
      error?.name === "ChunkLoadError" ||
      msg.includes("Cannot read properties of null (reading 'useContext')");

    if (isChunkError) {
      const now = Date.now();
      const lastReload = parseInt(sessionStorage.getItem("chunk_reload_time") || "0", 10);
      if (now - lastReload > 8000) {
        sessionStorage.setItem("chunk_reload_time", String(now));
        this.clearCachesAndReload();
      }
      return;
    }

    supportAPI.reportScreenError(error).catch(() => {});
  }

  clearCachesAndReload = async () => {
    try {
      if ("caches" in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch {
      // ignore cache API errors
    }
    window.location.reload();
  };

  handleReload = () => {
    sessionStorage.removeItem("chunk_reload_time");
    sessionStorage.removeItem("chunk_reload_attempted");
    this.clearCachesAndReload();
  };

  handleGoDashboard = () => {
    sessionStorage.removeItem("chunk_reload_time");
    sessionStorage.removeItem("chunk_reload_attempted");
    window.location.href = "/";
  };

  handleGoLogin = () => {
    sessionStorage.removeItem("chunk_reload_time");
    sessionStorage.removeItem("chunk_reload_attempted");
    window.location.href = loginPath();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-base-200 flex flex-col items-center justify-center p-6 text-center">
          <div className="bg-base-100 p-8 rounded-2xl shadow-xl max-w-md w-full border border-base-300">
            <div className="w-16 h-16 rounded-full bg-error/10 text-error flex items-center justify-center mx-auto mb-4">
              <FaExclamationTriangle className="w-8 h-8" />
            </div>
            <h2 className="text-xl font-bold text-base-content mb-2">Something went wrong</h2>
            <p className="text-sm text-base-content/70 mb-4">
              This page could not be shown. Reload it to continue. If it happens again, tell IT support what you were doing.
            </p>

            <div className="flex flex-col sm:flex-row gap-2">
              <button
                onClick={this.handleReload}
                className="btn btn-primary flex-1 gap-2 text-white font-medium text-xs shadow-sm"
              >
                <FaRedoAlt className="w-3.5 h-3.5" />
                Reload Page
              </button>
              <button
                onClick={this.handleGoDashboard}
                className="btn btn-outline btn-primary flex-1 text-xs"
              >
                Dashboard
              </button>
              <button
                onClick={this.handleGoLogin}
                className="btn btn-ghost flex-1 text-xs text-base-content/70"
              >
                Login
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
