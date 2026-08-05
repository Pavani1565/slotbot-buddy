import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { AuthProvider } from "@/hooks/useAuth";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import Index from "./pages/Index";
import AuthPage from "./pages/AuthPage";
import RoleSelectPage from "./pages/RoleSelectPage";
import Dashboard from "./pages/Dashboard";
import FacultyPage from "./pages/FacultyPage";
import SubjectsPage from "./pages/SubjectsPage";
import RoomsPage from "./pages/RoomsPage";
import GeneratePage from "./pages/GeneratePage";
import AbsencePage from "./pages/AbsencePage";
import TimetablePage from "./pages/TimetablePage";
import TeacherDashboard from "./pages/TeacherDashboard";
import StudentDashboard from "./pages/StudentDashboard";
import SettingsPage from "./pages/SettingsPage";
import BranchesPage from "./pages/BranchesPage";
import StudentsPage from "./pages/StudentsPage";
import AttendancePage from "./pages/AttendancePage";
import MarksPage from "./pages/MarksPage";
import ReportsPage from "./pages/ReportsPage";
import SharedTimetablePage from "./pages/SharedTimetablePage";
import TimetableHistoryPage from "./pages/TimetableHistoryPage";
import FacultySchedulesPage from "./pages/FacultySchedulesPage";
import AllTimetablesPage from "./pages/AllTimetablesPage";
import ImportTimetablePage from "./pages/ImportTimetablePage";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <AuthProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/auth" element={<AuthPage />} />
            <Route path="/role-select" element={<RoleSelectPage />} />

            {/* Public shareable timetable — no auth required */}
            <Route path="/timetable/share/:sectionId" element={<SharedTimetablePage />} />

            {/* Admin/Teacher edit routes */}
            <Route path="/dashboard" element={<ProtectedRoute allowedRoles={['admin']}><Dashboard /></ProtectedRoute>} />
            <Route path="/settings" element={<ProtectedRoute allowedRoles={['admin']}><SettingsPage /></ProtectedRoute>} />
            <Route path="/faculty" element={<ProtectedRoute allowedRoles={['admin']}><FacultyPage /></ProtectedRoute>} />
            <Route path="/subjects" element={<ProtectedRoute allowedRoles={['admin']}><SubjectsPage /></ProtectedRoute>} />
            <Route path="/classrooms" element={<ProtectedRoute allowedRoles={['admin']}><RoomsPage roomType="classroom" /></ProtectedRoute>} />
            <Route path="/labs" element={<ProtectedRoute allowedRoles={['admin']}><RoomsPage roomType="lab" /></ProtectedRoute>} />
            <Route path="/branches" element={<ProtectedRoute allowedRoles={['admin']}><BranchesPage /></ProtectedRoute>} />
            <Route path="/generate" element={<ProtectedRoute allowedRoles={['admin']}><GeneratePage /></ProtectedRoute>} />
            <Route path="/absence" element={<ProtectedRoute allowedRoles={['admin']}><AbsencePage /></ProtectedRoute>} />
            <Route path="/timetable" element={<ProtectedRoute allowedRoles={['admin']}><TimetablePage /></ProtectedRoute>} />
            <Route path="/timetable/history" element={<ProtectedRoute allowedRoles={['admin']}><TimetableHistoryPage /></ProtectedRoute>} />
            <Route path="/faculty-schedules" element={<ProtectedRoute allowedRoles={['admin']}><FacultySchedulesPage /></ProtectedRoute>} />
            <Route path="/timetables/all" element={<ProtectedRoute allowedRoles={['admin']}><AllTimetablesPage /></ProtectedRoute>} />
            <Route path="/timetable/import" element={<ProtectedRoute allowedRoles={['admin']}><ImportTimetablePage /></ProtectedRoute>} />

            {/* Teacher hub */}
            <Route path="/teacher" element={<ProtectedRoute allowedRoles={['admin', 'teacher']}><TeacherDashboard /></ProtectedRoute>} />

            {/* Attendance / Marks / Reports / Students (admin + teacher) */}
            <Route path="/students" element={<ProtectedRoute allowedRoles={['admin', 'teacher']}><StudentsPage /></ProtectedRoute>} />
            <Route path="/attendance" element={<ProtectedRoute allowedRoles={['admin', 'teacher']}><AttendancePage /></ProtectedRoute>} />
            <Route path="/marks" element={<ProtectedRoute allowedRoles={['admin', 'teacher']}><MarksPage /></ProtectedRoute>} />
            <Route path="/reports" element={<ProtectedRoute allowedRoles={['admin', 'teacher']}><ReportsPage /></ProtectedRoute>} />

            {/* Student route */}
            <Route path="/student" element={<ProtectedRoute allowedRoles={['student']}><StudentDashboard /></ProtectedRoute>} />

            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
