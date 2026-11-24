import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PageHeader, LoadingState } from '@/components/states';
export default function UiPreview(){return <div className="page"><PageHeader title="Компоненты Lumio" description="Локальный стенд дизайн-системы."/><Card className="space-y-5"><h2 className="section-title">Действия и поля</h2><div className="flex flex-wrap gap-3"><Button onClick={()=>toast.success('Действие выполнено')}>Основная кнопка</Button><Button variant="secondary">Вторичная</Button><Button disabled>Недоступно</Button><Badge>Запланировано</Badge></div><div className="field max-w-md"><label htmlFor="example" className="label">Название занятия</label><Input id="example" placeholder="Например, математика"/></div><Dialog><DialogTrigger asChild><Button variant="secondary">Открыть окно</Button></DialogTrigger><DialogContent><DialogTitle className="section-title">Доступное диалоговое окно</DialogTitle><DialogDescription>Tab перемещает фокус внутри окна, Escape закрывает его.</DialogDescription></DialogContent></Dialog></Card><Tabs defaultValue="first"><TabsList><TabsTrigger value="first">Занятия</TabsTrigger><TabsTrigger value="second">Материалы</TabsTrigger></TabsList><TabsContent value="first" className="mt-5"><Card>Панель занятий</Card></TabsContent><TabsContent value="second" className="mt-5"><Card>Панель материалов</Card></TabsContent></Tabs><LoadingState/></div>;}
