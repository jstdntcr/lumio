import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { RequireSession, safeReturnPath } from './guard';
import { useSession } from './store';
const user = {
  id: 1,
  email: 's@example.com',
  name: 'Student',
  avatarUrl: null,
  role: 'student' as const,
  locale: 'ru' as const,
  currency: 'BYN' as const,
};

function view() {
  return render(
    <MemoryRouter initialEntries={['/admin']}>
      <Routes>
        <Route element={<RequireSession roles={['admin']} />}>
          <Route path="/admin" element={<p>Private admin data</p>} />
        </Route>
        <Route path="/login" element={<p>Login</p>} />
        <Route path="/forbidden" element={<p>Forbidden</p>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('Route boundaries', () => {
  it('redirects guests before rendering protected content', () => {
    useSession.setState({ status: 'anonymous', user: null, accessToken: null });
    view();
    expect(screen.getByText('Login')).toBeInTheDocument();
    expect(screen.queryByText('Private admin data')).not.toBeInTheDocument();
  });
  it('blocks a student from the admin route', () => {
    useSession.setState({
      status: 'authenticated',
      user,
      accessToken: 'token',
    });
    view();
    expect(screen.getByText('Forbidden')).toBeInTheDocument();
  });
  it('admits an administrator', () => {
    useSession.setState({
      status: 'authenticated',
      user: { ...user, role: 'admin' },
      accessToken: 'token',
    });
    view();
    expect(screen.getByText('Private admin data')).toBeInTheDocument();
  });
  it('rejects external and recursive return locations', () => {
    for (const value of [
      '//evil.example',
      'https://evil.example',
      '/\\evil.example',
      '/login#loop',
      '/register',
      null,
    ])
      expect(safeReturnPath(value)).toBe('/dashboard');

    expect(safeReturnPath('/lessons/12?view=calendar')).toBe('/lessons/12?view=calendar');
  });
});
