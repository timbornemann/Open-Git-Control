export async function ipcActionError(operation: () => Promise<{ success: boolean; error?: string }>, fallback: string): Promise<string | null> {
  try {
    const result = await operation();
    return result.success ? null : result.error || fallback;
  } catch (error) {
    return (error instanceof Error && error.message) || fallback;
  }
}
