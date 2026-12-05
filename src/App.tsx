import { lazy } from "react";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Toaster } from "sonner";
import { AppProvider } from "./context/AppContext";
import { ThemeProvider, useThemeContext } from "./context/ThemeContext";
import { HelpDialog } from "./components/HelpDialog";
import { CloseActionGuard } from "./components/CloseActionGuard";
import { FirstRunRestoreDialog } from "./components/FirstRunRestoreDialog";
import { WhatsNewOnUpdate } from "./components/WhatsNewDialog";
import { Layout } from "./components/Layout";
import { CODING_WORKSPACE_CONFIG, LOBSTER_WORKSPACE_CONFIG } from "./views/workspaceConfigs";
import { InsightsProvider } from "./context/InsightsContext";

// One chunk per route instead of one 1.5MB bundle: each view loads only when
// its route is first visited. See Layout.tsx for the Suspense boundary.
const Dashboard = lazy(() => import("./views/Dashboard").then((m) => ({ default: m.Dashboard })));
const MySkills = lazy(() => import("./views/MySkills").then((m) => ({ default: m.MySkills })));
const WorkspaceView = lazy(() => import("./views/WorkspaceView").then((m) => ({ default: m.WorkspaceView })));
const InstallSkills = lazy(() => import("./views/InstallSkills").then((m) => ({ default: m.InstallSkills })));
const Settings = lazy(() => import("./views/Settings").then((m) => ({ default: m.Settings })));
const ProjectDetail = lazy(() => import("./views/ProjectDetail").then((m) => ({ default: m.ProjectDetail })));
const Backup = lazy(() => import("./views/Backup").then((m) => ({ default: m.Backup })));
const Plugins = lazy(() => import("./views/Plugins").then((m) => ({ default: m.Plugins })));
const Insights = lazy(() => import("./views/Insights").then((m) => ({ default: m.Insights })));
const Memory = lazy(() => import("./views/Memory").then((m) => ({ default: m.Memory })));

function ThemedToaster() {
  const { resolvedTheme } = useThemeContext();
  return (
    <Toaster
      theme={resolvedTheme}
      position="bottom-right"
      toastOptions={{
        style: {
          background: "var(--color-surface)",
          border: "1px solid var(--color-border)",
          color: "var(--color-text-primary)",
        },
      }}
    />
  );
}

function App() {
  return (
    <ThemeProvider>
      <AppProvider>
        <BrowserRouter>
          <InsightsProvider>
          <Routes>
            <Route element={<Layout />}>
              <Route path="/" element={<Dashboard />} />
              <Route path="/my-skills" element={<MySkills />} />
              <Route path="/global-workspace" element={<WorkspaceView config={CODING_WORKSPACE_CONFIG} />} />
              <Route path="/global-workspace/:agentKey" element={<WorkspaceView config={CODING_WORKSPACE_CONFIG} />} />
              <Route path="/lobster-workspace" element={<WorkspaceView config={LOBSTER_WORKSPACE_CONFIG} />} />
              <Route path="/lobster-workspace/:agentKey" element={<WorkspaceView config={LOBSTER_WORKSPACE_CONFIG} />} />
              <Route path="/install" element={<InstallSkills />} />
              <Route path="/plugins" element={<Plugins />} />
              <Route path="/insights" element={<Insights />} />
              <Route path="/memory" element={<Memory />} />
              <Route path="/backup" element={<Backup />} />
              <Route path="/project/:id" element={<ProjectDetail />} />
              <Route path="/settings" element={<Settings />} />
            </Route>
          </Routes>
          <HelpDialog />
          <CloseActionGuard />
          <FirstRunRestoreDialog />
          <WhatsNewOnUpdate />
          </InsightsProvider>
        </BrowserRouter>
        <ThemedToaster />
      </AppProvider>
    </ThemeProvider>
  );
}

export default App;
