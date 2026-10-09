export const toSkipTake = ({ page, pageSize }) => ({ skip: (page - 1) * pageSize, take: pageSize });

export const paginated = (data, total, { page, pageSize }) => ({
  data,
  meta: { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) },
});
