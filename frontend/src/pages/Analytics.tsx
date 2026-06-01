import { useQuery } from '@tanstack/react-query';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts';
import { tasksApi } from '../api/tasks';
import { Spinner } from '../components/ui/Spinner';
import { useAuth } from '../contexts/AuthContext';

export function Analytics() {
  const { user } = useAuth();

  const { data, isLoading, error } = useQuery({
    queryKey: ['analytics'],
    queryFn: tasksApi.analytics,
    enabled: user?.role === 'ADMIN' || user?.role === 'MANAGER',
  });

  if (user?.role === 'MEMBER') {
    return (
      <div className="flex h-full items-center justify-center">
        <p className="text-gray-500">Analytics are available to Managers and Admins only.</p>
      </div>
    );
  }

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">Analytics</h1>
        <p className="text-sm text-gray-500">Task performance overview</p>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><Spinner size="lg" /></div>
      ) : error ? (
        <div className="rounded-lg bg-red-50 p-4 text-red-600 text-sm">Failed to load analytics</div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
            <StatCard
              label="Avg. Completion Time"
              value={data?.avgCompletionTimeHours != null ? `${data.avgCompletionTimeHours}h` : 'N/A'}
              description="Average time from creation to done"
            />
            <StatCard
              label="Completed Tasks"
              value={String(data?.totalDoneTasks ?? 0)}
              description="Total tasks marked as done"
            />
            <StatCard
              label="Users with Overdue Tasks"
              value={String(data?.overdueTasksPerUser.length ?? 0)}
              description="Members with at least one overdue task"
            />
          </div>

          <div className="rounded-xl border bg-white p-6 shadow-sm">
            <h2 className="mb-6 font-semibold text-gray-900">Overdue Tasks per User</h2>
            {!data?.overdueTasksPerUser.length ? (
              <div className="flex flex-col items-center py-10 text-gray-400">
                <p className="text-base font-medium">No overdue tasks</p>
                <p className="text-sm">Great — everyone is on track!</p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={data.overdueTasksPerUser.map((d) => ({ name: d.user.name, count: d.overdueCount }))}>
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip
                    contentStyle={{ borderRadius: '8px', border: '1px solid #e5e7eb', fontSize: '13px' }}
                    formatter={(value) => [`${value} overdue`, 'Tasks']}
                  />
                  <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                    {data.overdueTasksPerUser.map((_, i) => (
                      <Cell key={i} fill={i % 2 === 0 ? '#6366f1' : '#818cf8'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>

          {data?.overdueTasksPerUser.length > 0 && (
            <div className="rounded-xl border bg-white p-6 shadow-sm">
              <h2 className="mb-4 font-semibold text-gray-900">Overdue Breakdown</h2>
              <div className="overflow-hidden rounded-lg border">
                <table className="w-full text-sm">
                  <thead className="border-b bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                    <tr>
                      <th className="px-5 py-3 text-left">User</th>
                      <th className="px-5 py-3 text-left">Email</th>
                      <th className="px-5 py-3 text-right">Overdue Tasks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {data.overdueTasksPerUser
                      .sort((a, b) => b.overdueCount - a.overdueCount)
                      .map((item) => (
                        <tr key={item.user.id} className="hover:bg-gray-50">
                          <td className="px-5 py-3 font-medium text-gray-900">{item.user.name}</td>
                          <td className="px-5 py-3 text-gray-600">{item.user.email}</td>
                          <td className="px-5 py-3 text-right">
                            <span className="inline-flex items-center rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium text-red-700">
                              {item.overdueCount}
                            </span>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value, description }: { label: string; value: string; description: string }) {
  return (
    <div className="rounded-xl border bg-white p-6 shadow-sm">
      <p className="text-sm text-gray-500">{label}</p>
      <p className="mt-1 text-3xl font-bold text-gray-900">{value}</p>
      <p className="mt-1 text-xs text-gray-400">{description}</p>
    </div>
  );
}
