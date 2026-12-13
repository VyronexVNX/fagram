ALTER TABLE public.conversations ADD COLUMN created_by uuid;
DROP POLICY IF EXISTS "Users can create conversations" ON public.conversations;
CREATE POLICY "Users can create conversations" ON public.conversations FOR INSERT WITH CHECK (auth.uid() IS NOT NULL AND created_by = auth.uid());