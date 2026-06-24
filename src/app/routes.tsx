import { createMemoryRouter, Outlet } from "react-router";
import { Layout } from "./components/Layout";
import { ScanView } from "./components/views/ScanView";
import { SmartAnalysisView } from "./components/views/SmartAnalysisView";
import { ReviewExecuteView } from "./components/views/ReviewExecuteView";
import { HistoryView } from "./components/views/HistoryView";
import { DndProvider } from "react-dnd";
import { HTML5Backend } from "react-dnd-html5-backend";
import { AppProvider } from "./context/AppContext";

function Root() {
  // Main application root
  return (
    <AppProvider>
      <DndProvider backend={HTML5Backend}>
        <Layout />
      </DndProvider>
    </AppProvider>
  );
}

export const router = createMemoryRouter([
  {
    path: "/",
    Component: Root,
    children: [
      { index: true, Component: ScanView },
      { path: "smart-panel", Component: SmartAnalysisView },
      { path: "execute", Component: ReviewExecuteView },
      { path: "history", Component: HistoryView },
      { path: "*", Component: ScanView },
    ],
  },
]);
