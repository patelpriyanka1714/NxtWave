import { useQuery } from '@tanstack/react-query';
import { CheckSquare, FolderKanban, Clock, AlertTriangle } from 'lucide-react';
import { tasksApi } from '../api/tasks';
import { projectsApi } from '../api/projects';
import { useAuth } from '../contexts/AuthContext';
import { Spinner } from '../components/ui/Spinner';
import type { TaskStatus } from '../types';

const STATUS_LIST: TaskStatus[] = ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE', 'BLOCKED'];
const STATUS_LABELS: Record<TaskStatus, string> = {
  TODO: 'To Do', IN_PROGRESS: 'In Progress', IN_REVIEW: 'In Review', DONE: 'Done', BLOCKED: 'Blocked',
};
const STATUS_COLORS: Record<TaskStatus, string> = {
  TODO: 'bg-gray-100 text-gray-700',
  IN_PROGRESS: 'bg-blue-100 text-blue-700',
  IN_REVIEW: 'bg-yellow-100 text-yellow-700',
  DONE: 'bg-green-100 text-green-700',
  BLOCKED: 'bg-red-100 text-red-700',
};

export function Dashboard() {
  const { user } = useAuth();

  const { data: taskData, isLoading: tasksLoading } = useQuery({
    queryKey: ['tasks', 'dashboard'],
    queryFn: () => tasksApi.list({ limit: 100 }),
  });

  const { data: projectData, isLoading: projectsLoading } = useQuery({
    queryKey: ['projects', 'dashboard'],
    queryFn: () => projectsApi.list(1, 100),
  });

  const tasksByStatus = STATUS_LIST.reduce((acc, s) => {
    acc[s] = taskData?.data.filter((t) => t.status === s).length ?? 0;
    return acc;
  }, {} as Record<TaskStatus, number>);

  const overdueTasks = taskData?.data.filter(
    (t) => t.dueDate && new Date(t.dueDate) < new Date() && t.status !== 'DONE',
  ).length ?? 0;

  return (
    <div className="p-8">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-gray-500">Welcome back, {user?.name}</p>
      </div>

      {(tasksLoading || projectsLoading) ? (
        <div className="flex justify-center py-16"><Spinner size="lg" /></div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4 mb-8">
            <StatCard
              icon={<CheckSquare className="text-indigo-600" size={22} />}
              label="Total Tasks"
              value={taskData?.pagination.total ?? 0}
              bg="bg-indigo-50"
            />
            <StatCard
              icon={<FolderKanban className="text-emerald-600" size={22} />}
              label="Projects"
              value={projectData?.pagination.total ?? 0}
              bg="bg-emerald-50"
            />
            <StatCard
              icon={<Clock className="text-blue-600" size={22} />}
              label="In Progress"
              value={tasksByStatus.IN_PROGRESS}
              bg="bg-blue-50"
            />
            <StatCard
              icon={<AlertTriangle className="text-red-500" size={22} />}
              label="Overdue"
              value={overdueTasks}
              bg="bg-red-50"
            />
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border bg-white p-6 shadow-sm">
              <h2 className="mb-4 font-semibold text-gray-900">Tasks by Status</h2>
              <div className="space-y-3">
                {STATUS_LIST.map((status) => (
                  <div key={status} className="flex items-center justify-between">
                    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_COLORS[status]}`}>
                      {STATUS_LABELS[status]}
                    </span>
                    <div className="flex items-center gap-3">
                      <div className="h-2 w-32 overflow-hidden rounded-full bg-gray-100">
                        <div
                          className="h-full rounded-full bg-indigo-500"
                          style={{
                            width: `${taskData?.pagination.total ? (tasksByStatus[status] / taskData.pagination.total) * 100 : 0}%`,
                          }}
                        />
                      </div>
                      <span className="w-6 text-right text-sm font-medium text-gray-700">
                        {tasksByStatus[status]}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border bg-white p-6 shadow-sm">
              <h2 className="mb-4 font-semibold text-gray-900">Recent Projects</h2>
              {projectData?.data.length === 0 ? (
                <p className="text-sm text-gray-400">No projects yet</p>
              ) : (
                <div className="space-y-3">
                  {projectData?.data.slice(0, 5).map((p) => (
                    <div key={p.id} className="flex items-center justify-between rounded-lg border p-3">
                      <div>
                        <p className="text-sm font-medium text-gray-900">{p.name}</p>
                        {p.description && <p className="text-xs text-gray-500 truncate max-w-xs">{p.description}</p>}
                      </div>
                      <span className="text-xs text-gray-500">{p.taskCount} tasks</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function StatCard({ icon, label, value, bg }: { icon: React.ReactNode; label: string; value: number; bg: string }) {
  return (
    <div className="rounded-xl border bg-white p-5 shadow-sm">
      <div className={`inline-flex rounded-lg p-2.5 ${bg} mb-3`}>{icon}</div>
      <p className="text-2xl font-bold text-gray-900">{value}</p>
      <p className="text-sm text-gray-500">{label}</p>
    </div>
  );
}
