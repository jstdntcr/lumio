import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/states';
import { Button } from '@/components/ui/button';
export default function ForbiddenPage(){return <div className="page"><PageHeader title="Нет доступа" description="Этот раздел недоступен для вашей роли."/><Button asChild><Link to="/dashboard">В свой кабинет</Link></Button></div>;}
