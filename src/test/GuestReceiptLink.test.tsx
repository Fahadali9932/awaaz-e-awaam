import {describe,it,expect} from 'vitest';
import {render,screen,fireEvent} from '@testing-library/react';
import {LinkGuestComplaint} from '../components/citizen/LinkGuestComplaint';
describe('Guest linking confirmation',()=>{it('requires a complete private receipt and explicit ownership confirmation',()=>{render(<LinkGuestComplaint ur={false} onLinked={()=>{}}/>);const button=screen.getByRole('button',{name:'Link complaint'});expect(button).toBeDisabled();fireEvent.change(screen.getByLabelText('24-digit private tracking number'),{target:{value:'123456789012345678901234'}});expect(button).toBeDisabled();fireEvent.click(screen.getByRole('checkbox'));expect(button).toBeEnabled();});});
