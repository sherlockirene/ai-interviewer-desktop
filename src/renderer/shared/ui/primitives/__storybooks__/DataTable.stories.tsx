import type { Meta, StoryObj } from '@storybook/react';
import { DataTable } from '../DataTable';

const meta: Meta<typeof DataTable> = {
  title: 'Primitives/DataTable',
  component: DataTable,
  parameters: {
    docs: {
      description: {
        component: 'Soft-surface data table with configurable columns and custom renderers',
      },
    },
  },
};

export default meta;
type Story = StoryObj<typeof DataTable>;

interface Person {
  id: string;
  name: string;
  age: number;
  status: string;
}

const sampleData: Person[] = [
  { id: '1', name: 'Alice Johnson', age: 28, status: 'active' },
  { id: '2', name: 'Bob Smith', age: 34, status: 'inactive' },
  { id: '3', name: 'Carol White', age: 42, status: 'active' },
];

const defaultColumns = [
  { key: 'name', header: 'Name' },
  { key: 'age', header: 'Age' },
  { key: 'status', header: 'Status' },
];

export const Default: Story = {
  args: {
    data: sampleData,
    columns: defaultColumns,
  },
};

export const CustomRender: Story = {
  args: {
    data: sampleData,
    columns: [
      { key: 'name', header: 'Name' },
      {
        key: 'age',
        header: 'Age',
        render: (item) => {
          const person = item as Person;
          return (
            <span className="text-cyan-400 font-mono">{person.age} years</span>
          );
        },
      },
      {
        key: 'status',
        header: 'Status',
        render: (item) => {
          const person = item as Person;
          return (
            <span
              className={`inline-flex px-2 py-0.5 rounded text-xs font-medium ${
                person.status === 'active'
                ? 'bg-green-500/20 text-green-400'
                : 'bg-zinc-500/20 text-zinc-400'
              }`}
            >
              {person.status}
            </span>
          );
        },
      },
    ],
  },
};

export const Empty: Story = {
  args: {
    data: [],
    columns: defaultColumns,
  },
};
