import { ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

const PageHeader = ({ title, subtitle, backTo = '/dashboard', backLabel = 'Back to Dashboard' }: { title: string; subtitle?: string; backTo?: string; backLabel?: string }) => {
  const navigate = useNavigate();
  return (
    <div className="mb-8">
      <button onClick={() => navigate(backTo)} className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors mb-4 font-body">
        <ArrowLeft className="w-4 h-4" /> {backLabel}
      </button>
      <h1 className="text-3xl font-bold font-display text-foreground">{title}</h1>
      {subtitle && <p className="text-muted-foreground mt-1">{subtitle}</p>}
    </div>
  );
};

export default PageHeader;