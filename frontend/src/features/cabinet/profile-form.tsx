import { useRef, useState, type FormEvent } from 'react';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import type { Profile, Subject } from '@/api/types';
import { resources } from '@/api/resources';
import { errorMessage } from '@/api/client';
import { useSession } from '@/features/auth/store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { Card } from '@/components/ui/card';
import { refreshCabinet } from './queries';
import { queryClient } from '@/lib/query-client';

export function ProfileForm({ data, subjects }: { data: Profile; subjects: Subject[] }) {
  const { t } = useTranslation();
  const lock = useRef(false);
  const role = data.user.role;
  const source = data.tutor || data.student;
  const [name, setName] = useState(data.user.name || '');
  const [avatar, setAvatar] = useState(data.user.avatarUrl || '');
  const [phone, setPhone] = useState(source?.phone || '');
  const [goal, setGoal] = useState(data.student?.goal || '');
  const [grade, setGrade] = useState(String(data.student?.grade || ''));
  const [city, setCity] = useState(data.tutor?.city || '');
  const [bio, setBio] = useState(data.tutor?.bio || '');
  const [rate, setRate] = useState(
    data.tutor?.hourlyRate == null ? '' : String(data.tutor.hourlyRate)
  );
  const [experience, setExperience] = useState(
    data.tutor?.experienceYears == null ? '' : String(data.tutor.experienceYears)
  );
  const [subjectIds, setSubjectIds] = useState(
    data.tutor?.subjects.map((subject) => subject.id) || []
  );
  const [validation, setValidation] = useState('');
  const mutation = useMutation({
    mutationFn: (body: unknown) => resources.updateProfile(body),
    onSuccess: (user) => {
      useSession.setState((state) => ({
        user:
          state.user?.id === user.id
            ? { ...state.user, name: user.name, avatarUrl: user.avatarUrl }
            : state.user,
      }));
      refreshCabinet();
      void queryClient.invalidateQueries({ queryKey: ['public'] });
    },
  });

  async function save(event: FormEvent) {
    event.preventDefault();

    if (lock.current) return;

    if (
      !name.trim() ||
      (role === 'tutor' && (!subjectIds.length || (data.tutor?.onboardingRequired && !city.trim())))
    ) {
      setValidation(
        data.tutor?.onboardingRequired ? 'cab.completeTutorProfile' : 'cab.profileRequired'
      );

      return;
    }

    const profile =
      role === 'student'
        ? { phone, goal, grade: grade ? Number(grade) : null }
        : role === 'tutor'
          ? {
              phone,
              city,
              bio,
              hourlyRate: rate ? Number(rate) : null,
              experienceYears: experience ? Number(experience) : null,
              subjectIds,
            }
          : undefined;

    setValidation('');
    lock.current = true;

    try {
      await mutation.mutateAsync({
        name: name.trim(),
        avatarUrl: avatar.trim() || null,
        profile,
      });
    } catch {
      /* Keep unsaved values. */
    } finally {
      lock.current = false;
    }
  }

  return (
    <Card>
      <form onSubmit={save} className="grid gap-4 lg:grid-cols-2" aria-busy={mutation.isPending}>
        {data.tutor?.onboardingRequired && (
          <p className="lg:col-span-2" role="status">
            {t('cab.completeTutorProfile')}
          </p>
        )}
        <div className="field">
          <label className="label" htmlFor="profile-name">
            {t('Имя')}
          </label>
          <Input
            id="profile-name"
            required
            maxLength={255}
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={mutation.isPending}
          />
        </div>
        <div className="field">
          <label className="label" htmlFor="profile-avatar">
            {t('cab.avatarUrl')}
          </label>
          <Input
            id="profile-avatar"
            type="url"
            maxLength={255}
            placeholder="https://"
            value={avatar}
            onChange={(e) => setAvatar(e.target.value)}
            disabled={mutation.isPending}
          />
        </div>
        {source && (
          <div className="field">
            <label className="label" htmlFor="profile-phone">
              {t('cab.phone')}
            </label>
            <Input
              id="profile-phone"
              type="tel"
              maxLength={255}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              disabled={mutation.isPending}
            />
          </div>
        )}
        {role === 'student' && (
          <>
            <div className="field">
              <label className="label" htmlFor="profile-grade">
                {t('auth.grade')}
              </label>
              <Input
                id="profile-grade"
                type="number"
                min="1"
                max="11"
                value={grade}
                onChange={(e) => setGrade(e.target.value)}
                disabled={mutation.isPending}
              />
            </div>
            <div className="field lg:col-span-2">
              <label className="label" htmlFor="profile-goal">
                {t('auth.goal')}
              </label>
              <textarea
                id="profile-goal"
                rows={3}
                maxLength={2000}
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                disabled={mutation.isPending}
                className="rounded-xl border bg-background p-3"
              />
            </div>
          </>
        )}
        {role === 'tutor' && (
          <>
            <div className="field">
              <label className="label" htmlFor="profile-city">
                {t('landing.search.city')}
              </label>
              <Input
                id="profile-city"
                maxLength={255}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                disabled={mutation.isPending}
              />
            </div>
            <div className="field">
              <label className="label" htmlFor="profile-rate">
                {t('cab.baseRate')}
              </label>
              <Input
                id="profile-rate"
                type="number"
                min="0"
                max="1000000"
                value={rate}
                onChange={(e) => setRate(e.target.value)}
                disabled={mutation.isPending}
              />
            </div>
            <div className="field">
              <label className="label" htmlFor="profile-experience">
                {t('cab.experience')}
              </label>
              <Input
                id="profile-experience"
                type="number"
                min="0"
                max="80"
                value={experience}
                onChange={(e) => setExperience(e.target.value)}
                disabled={mutation.isPending}
              />
            </div>
            <fieldset className="lg:col-span-2">
              <legend className="mb-2 font-semibold">{t('catalog.subjects')}</legend>
              <div className="flex flex-wrap gap-x-5 gap-y-2">
                {subjects.map((subject) => (
                  <label
                    key={subject.id}
                    className="flex min-h-11 cursor-pointer items-center gap-3"
                  >
                    <Checkbox
                      checked={subjectIds.includes(subject.id)}
                      disabled={mutation.isPending}
                      onChange={(e) =>
                        setSubjectIds((ids) =>
                          e.target.checked
                            ? [...ids, subject.id]
                            : ids.filter((id) => id !== subject.id)
                        )
                      }
                    />
                    {subject.name}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="field lg:col-span-2">
              <label className="label" htmlFor="profile-bio">
                {t('cab.bio')}
              </label>
              <textarea
                id="profile-bio"
                rows={5}
                maxLength={10000}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                disabled={mutation.isPending}
                className="rounded-xl border bg-background p-3"
              />
            </div>
          </>
        )}
        <div className="space-y-3 lg:col-span-2">
          {validation && (
            <p role="alert" className="text-destructive">
              {t(validation)}
            </p>
          )}
          {mutation.isError && (
            <p role="alert" className="text-destructive">
              {errorMessage(mutation.error)}
            </p>
          )}
          {mutation.isSuccess && (
            <p role="status" className="text-accent-foreground">
              {t('cab.saved')}
            </p>
          )}
          <Button type="submit" disabled={mutation.isPending}>
            {t(mutation.isPending ? 'cab.saving' : 'cab.save')}
          </Button>
        </div>
      </form>
    </Card>
  );
}
