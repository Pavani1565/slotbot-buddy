import { LucideIcon } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

/**
 * Dashboard Card Component
 * Displays an icon button card for navigation
 */
interface DashboardCardProps {
  title: string;
  description: string;
  icon: LucideIcon;
  to: string;
  color: string; // tailwind bg class token
}

const DashboardCard = ({ title, description, icon: Icon, to, color }: DashboardCardProps) => {
  const navigate = useNavigate();

  return (
    <button
      onClick={() => navigate(to)}
      className="group bg-card rounded-xl p-6 card-shadow hover:card-hover-shadow transition-all duration-300 hover:-translate-y-1 text-left w-full"
    >
      <div className={`w-14 h-14 rounded-xl ${color} flex items-center justify-center mb-4 group-hover:scale-110 transition-transform duration-300`}>
        <Icon className="w-7 h-7 text-primary-foreground" />
      </div>
      <h3 className="font-display font-semibold text-card-foreground text-lg mb-1">{title}</h3>
      <p className="text-sm text-muted-foreground">{description}</p>
    </button>
  );
};

export default DashboardCard;
