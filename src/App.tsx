import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Index from "./pages/Index";
import Dashboard from "./pages/Dashboard";
import FacultyPage from "./pages/FacultyPage";
import SubjectsPage from "./pages/SubjectsPage";
import RoomsPage from "./pages/RoomsPage";
import GeneratePage from "./pages/GeneratePage";
import AbsencePage from "./pages/AbsencePage";
import TimetablePage from "./pages/TimetablePage";
import NotFound from "./pages/NotFound";
import SettingsPage from "./pages/SettingsPage";
const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Index />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/faculty" element={<FacultyPage />} />
          <Route path="/subjects" element={<SubjectsPage />} />
          <Route path="/classrooms" element={<RoomsPage roomType="classroom" />} />
          <Route path="/labs" element={<RoomsPage roomType="lab" />} />
          <Route path="/generate" element={<GeneratePage />} />
          <Route path="/absence" element={<AbsencePage />} />
          <Route path="/timetable" element={<TimetablePage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
