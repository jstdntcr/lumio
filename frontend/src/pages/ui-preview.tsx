import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PageHeader, LoadingState } from '@/components/states';

export default function UiPreview() {
  const { t } = useTranslation();

  return (
    <div className="page">
      <PageHeader
        title={t('Компоненты Lumio')}
        description={t('Локальный стенд дизайн-системы.')}
      />
      <Card className="space-y-5">
        <h2 className="section-title">{t('Действия и поля')}</h2>
        <div className="flex flex-wrap gap-3">
          <Button onClick={() => toast.success(t('Действие выполнено'))}>
            {t('Основная кнопка')}
          </Button>
          <Button variant="secondary">{t('Вторичная')}</Button>
          <Button disabled>{t('Недоступно')}</Button>
          <Badge>{t('Запланировано')}</Badge>
        </div>
        <div className="field max-w-md">
          <label htmlFor="example" className="label">
            {t('Название занятия')}
          </label>
          <Input id="example" placeholder={t('Например, математика')} />
        </div>
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="secondary">{t('Открыть окно')}</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogTitle className="section-title">{t('Доступное диалоговое окно')}</DialogTitle>
            <DialogDescription>
              {t('Tab перемещает фокус внутри окна, Escape закрывает его.')}
            </DialogDescription>
          </DialogContent>
        </Dialog>
      </Card>
      <Tabs defaultValue="first">
        <TabsList>
          <TabsTrigger value="first">{t('Занятия')}</TabsTrigger>
          <TabsTrigger value="second">{t('Материалы')}</TabsTrigger>
        </TabsList>
        <TabsContent value="first" className="mt-5">
          <Card>{t('Панель занятий')}</Card>
        </TabsContent>
        <TabsContent value="second" className="mt-5">
          <Card>{t('Панель материалов')}</Card>
        </TabsContent>
      </Tabs>
      <LoadingState />
    </div>
  );
}
