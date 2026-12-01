import React, { useEffect } from 'react';
import { CalendarLocale, YearCalendar } from '../lib/Calendar';
import { useDispatch, useStore } from '../hooks';
import { getMarks, putMarks } from '../api';
import { State } from '../state/state';
import { Dispatch } from 'react';

export default function CalendarContainer() {
  const store = useStore() as State;
  const dispatch = useDispatch() as Dispatch<any>;

  useEffect(() => {
    if (!store.isLoading) return;

    const asyncOp = async () => {
      let marks: string[];

      try {
        marks = await getMarks('token');
      } catch (error) {
        console.error(error);
        return;
      }

      const marks2 = {} as Record<string, string[]>;

      for (const date of marks) {
        marks2[date] = ['red'];
      }

      dispatch({ type: 'marks/loaded', payload: marks2 });
    }

    asyncOp();
  }, [dispatch, store]);

  useEffect(() => {
    if (!store.isDirty) {
      return;
    }

    const asyncOp = async () => {
      const marks = Object.keys(store.marks);

      try {
        await putMarks('token', marks);
      } catch (error) {
        console.error(error);
        return;
      }

      dispatch({ type: 'marks/saved' });
    }

    asyncOp();
  }, [dispatch, store]);

  const handleClick = (date: string) => {
    dispatch({ type: 'marks/toggle', payload: { [date]: ['red'] } });
  };

  return (
    <CalendarLocale locale="ru-RU">
      {
        store.isLoading
          ? <div>Loading...</div>
          : <YearCalendar year={store.year} marks={store.marks} onClick={handleClick} />
      }
    </CalendarLocale>
  );
}
