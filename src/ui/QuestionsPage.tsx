import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { repo } from '../data/repo';
import { collectQuestions } from '../domain/review';
import { Empty, Page } from './components';
import { useData } from './data';
import { QuestionCard } from './Questions';
import { useToast } from './toast';

export default function QuestionsPage() {
  const { history, exercises } = useData();
  const navigate = useNavigate();
  const toast = useToast();
  const questions = useMemo(() => collectQuestions(history, exercises), [history, exercises]);
  return (
    <Page title="Unclear ledger lines" back={{ to: '/settings', name: 'Settings' }}>
      {questions.length ? (
        <p className="text-soft">
          These sets count once they are answered here, or corrected and imported again.
        </p>
      ) : (
        <Empty>Nothing left on this list.</Empty>
      )}
      <ul className="grid gap-5 @4xl:grid-cols-2">
        {questions.map((q) => (
          <QuestionCard
            key={q.key}
            question={q}
            exercises={exercises}
            onAnswer={(a) => void repo.answerQuestion(q, a)}
            onDismiss={() => {
              void repo.dismissQuestion(q, true);
              toast('Removed from the list', () => void repo.dismissQuestion(q, false));
            }}
            onOpen={(item) => void navigate(`/sessions/${item.session.id}?edit=1`)}
          />
        ))}
      </ul>
    </Page>
  );
}
