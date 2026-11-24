import { Link } from 'react-router-dom';
import { PageHeader } from '@/components/states';
import { Button } from '@/components/ui/button';
export default function NotFoundPage(){return <div className="page"><PageHeader title="Страница не найдена" description="Возможно, адрес изменился. Вернитесь на главную и продолжите оттуда."/><Button asChild><Link to="/">На главную</Link></Button></div>;}
