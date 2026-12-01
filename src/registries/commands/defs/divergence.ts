import {
  runVectorCalculus,
  vectorField,
  type Command,
  variablesParam,
  vectorCalculusTitle,
} from '../types';

const divergence: Command = {
  id: 'divergence',
  title: (ctx, args) => vectorCalculusTitle('∇·', ctx, args),
  params: [variablesParam('div')],
  slash: 'divergence',
  aliases: ['div'],
  description: 'Divergence of a vector field',
  appliesTo: ({ facts }) => {
    const n = vectorField(facts);
    return n === undefined ? 0 : 0.5;
  },
  run: (ctx, cas, args) => runVectorCalculus(ctx, cas, 'div', args),
};

export default divergence;
